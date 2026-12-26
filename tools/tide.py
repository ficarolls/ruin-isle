"""Builds public/tide.glb: Mother Tide, the great sea serpent of the shore: our own Tripo model of her head and neck,
and a long body made here that the game lays along its own path.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/tide.py -- tide-model.glb public/tide.glb

- tide-model.glb: her head and neck from Tripo Studio (model 01a2b3a1-e917-7927-90ca-8279fd02f40e, made from our own
  four views of the accepted pictures guardian-4 and 10-serpent, mouth half open), exported as GLB and decoded from
  Meshopt first: npx @gltf-transform/cli copy tide.meshopt.glb tide-model.glb

She looks down +X, her left is +Y, z up, in metres (the file is 1 tall; the extras give her height). What is made here:
- the lower jaw on its own bone `Jaw` (cut on the scan's own lip line), opening to 70 degrees; a deep dark violet gullet
  behind it; her mouth's corners a little down at rest;
- eyes a third larger, dark slits set under the brow (`_eyes` 1), read at 20 m;
- the saddle between her crests (where the hero stands) in moss-green worn leaves instead of a grey plate; its centre
  and size in the extras `tide.saddle` (in the file's units, on the bone Head);
- the body: one tube of 64 rings from the neck's cut to the tail, its texture a strip of the scan's own neck leaves
  repeated down its length, on Spine1..Spine24 (the game lays these along its own curve each frame), a tail fin on
  TailFin, ten coral fronds along the back;
- masks for the game: `_sick` (violet patches of the sickness, on the scales), `_ash` (pale crust on the barnacles).
Clips (the head and neck; the spine lies straight back unless a clip says otherwise): Swim (a wave down the body),
Coil (the body wound on the sea floor, the head raised), BurstUp (head and neck burst up and out), MouthOpen (wide, held:
the Dawn goes in), Bite, Hurt, Lift (head level and still, high: the hero rides on it), Healed.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Rigged  # noqa: E402
from finish_glb import finish_glb  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
HEAD_LONG = 9.0                                          # metres, beak to the neck's back
HEAD_TRIS = 8000
RINGS, AROUND, SPINES = 64, 12, 24
BODY_LONG = 44.0

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SOURCE)
for o in list(bpy.data.objects):
    if o.type != 'MESH' or o.name.startswith('Icosphere'):
        bpy.data.objects.remove(o)
body = next(o for o in bpy.data.objects if o.type == 'MESH')
body.data.transform(body.matrix_world)
body.matrix_world.identity()
# Turned to look down +X (the scan looks down -X), in metres.
body.data.transform(Matrix.Scale(HEAD_LONG, 4) @ Matrix.Rotation(math.pi, 4, 'Z'))
body.name = body.data.name = 'TideBody'
S = HEAD_LONG
flip = lambda x, y, z: Vector((-x * S, -y * S, z * S))  # scan units (as probed) to her frame in metres
CUT = flip(.345, 0, -.323)                               # the neck's flat cut, underneath at the back
CORNER = flip(-.08, 0, -.012)                            # the mouth's corner, where the jaw hinges
EYE = flip(-.19, .13, .033)                              # her left eye on the scan (the right is mirrored)

# Thinned, welded first (Tripo splits points along the texture's seams).
bm = bmesh.new()
bm.from_mesh(body.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
bm.to_mesh(body.data)
bm.free()
mod = body.modifiers.new('Thin', 'DECIMATE')
mod.ratio = HEAD_TRIS / len(body.data.polygons)
bpy.context.view_layer.objects.active = body
bpy.ops.object.modifier_apply(modifier='Thin')
print('HEAD TRIANGLES', len(body.data.polygons))

image = next(n for n in body.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE').image
W, H = image.size
px = np.array(image.pixels[:], dtype=np.float32).reshape(H, W, 4)
me = body.data
uvl = me.uv_layers.active.data
P = np.array([v.co for v in me.vertices])
N = np.array([v.normal for v in me.vertices])
UV = np.zeros((len(P), 2))
for loop in me.loops:
    UV[loop.vertex_index] = uvl[loop.index].uv
COL = px[(UV[:, 1] % 1 * (H - 1)).astype(int), (UV[:, 0] % 1 * (W - 1)).astype(int), :3]


def texel(u):
    return int(u[1] % 1 * (H - 1)), int(u[0] % 1 * (W - 1))


# --- the saddle: its grey plate becomes moss-green worn leaves -----------------------------------------------------------
grey = (COL.min(1) > .55) & (COL.max(1) - COL.min(1) < .08) & (N[:, 2] > .7) & (P[:, 2] > .1 * S) & (P[:, 0] > -.1 * S)
rng = np.random.default_rng(8)
for poly in me.polygons:
    if not all(grey[v] for v in poly.vertices):
        continue
    pts = np.array([uvl[i].uv for i in poly.loop_indices]) * (W, H)
    x0, y0 = np.maximum(np.floor(pts.min(0)).astype(int) - 2, 0)
    x1, y1 = np.minimum(np.ceil(pts.max(0)).astype(int) + 2, (W - 1, H - 1))
    gy, gx = np.mgrid[y0:y1 + 1, x0:x1 + 1]
    leaf = .5 + .5 * np.sin(gx * .35 + np.sin(gy * .21) * 3) * np.cos(gy * .3)
    moss = np.stack([.3 + .1 * leaf, .44 + .14 * leaf, .26 + .06 * leaf], -1)
    px[y0:y1 + 1, x0:x1 + 1, :3] = moss
SADDLE = P[grey].mean(0) if grey.any() else flip(-.1, 0, .13)
SADDLE_HALF = (np.ptp(P[grey][:, 0]) / 2, np.ptp(P[grey][:, 1]) / 2) if grey.any() else (1.5, 1.2)
print('SADDLE at', np.round(SADDLE, 2), 'half', np.round(SADDLE_HALF, 2))

# --- patches of colour for the parts made here, in free squares of the texture ------------------------------------------
taken = np.zeros((H, W), bool)
for poly in me.polygons:
    pts = np.array([uvl[i].uv for i in poly.loop_indices]) * (W, H)
    x0, y0 = np.maximum(np.floor(pts.min(0)).astype(int) - 4, 0)
    x1, y1 = np.minimum(np.ceil(pts.max(0)).astype(int) + 4, (W - 1, H - 1))
    taken[y0:y1 + 1, x0:x1 + 1] = True
spots, free = {}, []
for y in range(0, H - 64, 32):
    for x in range(0, W - 64, 32):
        if not taken[y:y + 64, x:x + 64].any() and all(abs(y - a) >= 64 or abs(x - b) >= 64 for a, b in free):
            free.append((y, x))
PATCH = {'eye': (.05, .04, .08), 'shine': (.78, .8, .9), 'gullet': (.12, .05, .2), 'frond': (.62, .5, .9), 'fin': (.3, .62, .64)}
assert len(free) >= len(PATCH), f'only {len(free)} free squares'
for (y, x), (name, rgb) in zip(free, PATCH.items()):
    px[y + 8:y + 56, x + 8:x + 56, :3] = rgb
    spots[name] = ((x + 32) / W, (y + 32) / H)
image.pixels[:] = px.ravel()
image.update()

# --- groups: the jaw on the lip line, the head, the neck ------------------------------------------------------------------
# Below the lip line and ahead of the corner, the lower jaw; the mouth's dark inside goes with the jaw where it faces up.
split = lambda x: CORNER.z + (x - CORNER.x) * .02
dark = (COL.max(1) < .5) & (COL[:, 2] > COL[:, 1])
jaw = np.zeros(len(P))
for i, (p, n) in enumerate(zip(P, N)):
    if p[0] < CORNER.x - .4:
        continue
    below = p[2] < split(p[0])
    if dark[i]:
        below = n[2] > 0
    if below:
        jaw[i] = np.clip((p[0] - CORNER.x + .4) / .9, 0, 1)
neck_t = np.clip((P[:, 0] - (CUT.x + 1.0)) / ((CORNER.x - 1.0) - (CUT.x + 1.0)), 0, 1)   # 0 at the cut .. 1 at the head
groups = {n: body.vertex_groups.new(name=n) for n in ('Neck1', 'Neck2', 'Head', 'Jaw')}
for i, t in enumerate(neck_t):
    rest = 1 - jaw[i]
    w = {'Neck1': max(0, 1 - 2 * t), 'Neck2': 1 - abs(2 * t - 1), 'Head': max(0, 2 * t - 1)}
    total = sum(w.values()) or 1
    for name, v in w.items():
        if v > 0:
            groups[name].add([i], rest * v / total, 'REPLACE')
    if jaw[i] > 0:
        groups['Jaw'].add([i], jaw[i], 'REPLACE')
print('JAW', int((jaw > .5).sum()), 'points')

# --- parts made here: eyes, the gullet, the body tube, the tail fin, fronds ----------------------------------------------
bm = bmesh.new()
bm.from_mesh(me)
uv = bm.loops.layers.uv.active
deform = bm.verts.layers.deform.active
eyes_layer = bm.verts.layers.float.new('_eyes')
bm.verts.ensure_lookup_table()
gidx = {g.name: g.index for g in body.vertex_groups}


def add_group(name):
    if name not in gidx:
        g = body.vertex_groups.new(name=name)
        gidx[name] = g.index
    return gidx[name]


def closed_rows(rows, uv_of, weights, eyes=0.0):
    vs = [[bm.verts.new(p) for p in row] for row in rows]
    n = len(vs[0])
    made = []
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            made.append(bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])))
    made.append(bm.faces.new(list(reversed(vs[0]))))
    made.append(bm.faces.new(vs[-1]))
    for f in made:
        for loop in f.loops:
            loop[uv].uv = uv_of(loop.vert)
    for row in vs:
        for v in row:
            for name, wv in weights(v.co).items():
                v[deform][add_group(name)] = wv
            v[eyes_layer] = eyes
    return vs


# Eyes: dark slits a third larger than the scan's, a little lower and deeper, under the brow; a pale glint.
for s in (1, -1):
    c = EYE.copy()
    c.y *= s
    c += Vector((0, -s * .06, -.12))
    out = Vector((0, s, .12)).normalized()
    a, b = Vector((1, 0, .1)).normalized(), out.cross(Vector((1, 0, .1))).normalized()
    rows = [[c + out * (d - .04) + a * .72 * math.cos(t) * r + b * .3 * math.sin(t) * r for t in np.linspace(0, 2 * math.pi, 10, endpoint=False)]
            for d, r in ((0, 1), (.05, .9), (.08, .5))]
    closed_rows(rows, lambda v: spots['eye'], lambda p: {'Head': 1.0}, eyes=1.0)
    g = c + out * .07 + a * .18 + Vector((0, 0, .06))
    closed_rows([[g + Vector((.06 * math.cos(t), 0, .06 * math.sin(t))) + out * d for t in np.linspace(0, 2 * math.pi, 6, endpoint=False)] for d in (0, .02)],
                lambda v: spots['shine'], lambda p: {'Head': 1.0}, eyes=1.0)
# The gullet: a deep dark violet pocket at the back of the mouth, so the open mouth goes dark and deep.
G = CORNER + Vector((-.3, 0, .05))
closed_rows([[G + Vector((-1.4 * k, .5 * (1 - .4 * k) * math.cos(t), .4 * (1 - .4 * k) * math.sin(t))) for t in np.linspace(0, 2 * math.pi, 8, endpoint=False)]
             for k in (0, .5, 1)], lambda v: spots['gullet'], lambda p: {'Head': 1.0})

# The body: its path from the neck's cut down, curving back along the floor, then straight away behind her.
tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
down = Vector((-.45, 0, -.9)).normalized()
path = []
for k in range(RINGS):
    t = k / (RINGS - 1)
    d = t * BODY_LONG
    if d < 4:
        q = CUT + down * d * .6 + Vector((-d * .45, 0, 0))
    else:
        q = Vector((CUT.x - 2.4 - (d - 4) * .98, 0, CUT.z - 2.2 - (d - 4) * .02))
    path.append(q)
radius = lambda t: (.95 + 1.0 * math.sin(math.pi * min(1, t / .25) / 2)) * (1 - .82 * max(0, (t - .3) / .7) ** 1.3)
neck_axis = (flip(.0, 0, .0) - CUT).normalized()
neck_r = 1.0


def bake_strip(size=256, strip=2.4):
    """The scan's own neck, unrolled: a texture `size` square, across it once round the neck, down it `strip` metres of
    the neck up from its cut, each texel the scan's colour where a ray from outside meets the neck."""
    from mathutils.interpolate import poly_3d_calc
    out = np.zeros((size, size, 4), np.float32)
    out[..., 3] = 1
    side0 = Vector((0, 1, 0))
    side0 -= neck_axis * side0.dot(neck_axis)
    side0.normalize()
    side1 = neck_axis.cross(side0)
    for j in range(size):
        c = CUT + neck_axis * (.4 + strip * j / size)
        for i in range(size):
            a = 2 * math.pi * i / size
            d = side0 * math.cos(a) + side1 * math.sin(a)
            hit = tree.ray_cast(c + d * 6, -d, 8)
            if hit[0] is None:
                continue
            poly = me.polygons[hit[2]]
            corners = [me.vertices[v].co for v in poly.vertices]
            w = poly_3d_calc(corners, hit[0])
            uvp = sum((Vector(uvl[li].uv) * wk for li, wk in zip(poly.loop_indices, w)), Vector((0, 0)))
            y, x = texel(uvp)
            out[j, i, :3] = px[y, x, :3]
    have = out[..., :3].sum(-1) > 0                      # texels no ray found: filled from their neighbours
    for _ in range(24):
        if have.all():
            break
        acc, cnt = np.zeros_like(out[..., :3]), np.zeros(have.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            acc += np.roll(out[..., :3] * have[..., None], (dy, dx), (0, 1))
            cnt += np.roll(have, (dy, dx), (0, 1))
        fill = ~have & (cnt > 0)
        out[..., :3][fill] = acc[fill] / cnt[fill][:, None]
        have |= fill
    img = bpy.data.images.new('TideScales', size, size)
    img.pixels[:] = out.ravel()
    img.pack()
    return img


neck_axis = (flip(.0, 0, .0) - CUT).normalized()
STRIP = 2.4                                              # metres of the scan's neck repeated down her length
scales_img = bake_strip(strip=STRIP)
print('BAKED the neck strip')
frame = []
rings = []
for k, q in enumerate(path):
    ahead = (path[min(k + 1, RINGS - 1)] - path[max(k - 1, 0)]).normalized()
    a = ahead.cross(Vector((0, 0, 1))).normalized()
    b = a.cross(ahead).normalized()
    t = k / (RINGS - 1)
    r = radius(t) * (1 + .05 * (k % 2))                  # a sawtooth: each ring of leaves over the next
    rings.append([q + (a * math.cos(2 * math.pi * i / AROUND) + b * math.sin(2 * math.pi * i / AROUND)) * r for i in range(AROUND)])
    frame.append((q, ahead, a, b))
arc = np.cumsum([0] + [(path[k] - path[k - 1]).length for k in range(1, RINGS)])
SPINE_AT = [arc[-1] * j / SPINES for j in range(SPINES + 1)]
vs = [[bm.verts.new(p) for p in row] for row in rings]
for k, row in enumerate(vs):
    s_ = arc[k] / (arc[-1] / SPINES)
    j0 = min(int(s_), SPINES - 1)
    f = s_ - j0
    for v in row:
        v[deform][add_group(f'Spine{j0 + 1}')] = 1 - f
        if j0 + 1 < SPINES:
            v[deform][add_group(f'Spine{j0 + 2}')] = f
        else:
            v[deform][add_group(f'Spine{j0 + 1}')] = 1.0
        if k < 3:                                        # the first rings blend into the neck
            v[deform][add_group('Neck1')] = .5 * (1 - k / 3)
for k, (a_, b_) in enumerate(zip(vs, vs[1:])):
    for i in range(AROUND):
        j = (i + 1) % AROUND
        f = bm.faces.new((a_[i], a_[j], b_[j], b_[i]))
        f.material_index = 1                             # the body's own material: the scan's neck strip repeated
        for loop, (kk, ii) in zip(f.loops, ((k, i), (k, j if j else AROUND), (k + 1, j if j else AROUND), (k + 1, i))):
            loop[uv].uv = (ii / AROUND, arc[kk] / STRIP)
end_cap = bm.faces.new(list(reversed(vs[-1])))
for loop in end_cap.loops:
    loop[uv].uv = spots['fin']
# The tail fin: a broad flat leaf at the end, on TailFin.
end, ahead, a, b = frame[-1]
for w in (1, -.6):                                      # an upper and a smaller lower lobe
    top = [end - ahead * (2.0 * u) + b * (1.9 * math.sin(math.pi * u) * w) for u in np.linspace(.02, 1, 6)]
    base = [end - ahead * (2.0 * u) for u in np.linspace(.02, 1, 6)]
    loop_pts = [[p + a * .08 for p in top] + [p + a * .08 for p in reversed(base)], [p - a * .08 for p in top] + [p - a * .08 for p in reversed(base)]]
    closed_rows(loop_pts, lambda v: spots['fin'], lambda p: {'TailFin': 1.0})
# Ten coral fronds along her back, laid back by the current.
for j in range(10):
    k = 4 + j * 5
    q, ahead, a, b = frame[k]
    top = q + b * radius(k / (RINGS - 1)) * .95
    size = 1.1 * (1 - j / 14)
    rows = []
    for u in np.linspace(0, 1, 4):
        c = top + b * size * u * .8 - ahead * size * u * .9
        rr = .32 * size * math.sin(math.pi * (.15 + .85 * u)) + .02
        rows.append([c + a * rr * math.cos(t) + ahead * rr * .4 * math.sin(t) for t in np.linspace(0, 2 * math.pi, 6, endpoint=False)])
    s_ = arc[k] / (arc[-1] / SPINES)
    closed_rows(rows, lambda v: spots['frond'], lambda p, n=min(int(s_), SPINES - 1): {f'Spine{n + 1}': 1.0})
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=bm.faces)
mat = bpy.data.materials.new('TideScales')
mat.use_nodes = True
tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
tex.image = scales_img
mat.node_tree.links.new(tex.outputs['Color'], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
me.materials.append(mat)
bm.to_mesh(me)
bm.free()
print('ALL TRIANGLES', len(me.polygons))

# --- masks: the sickness on the scales and the ash on the barnacles --------------------------------------------------------
P = np.array([v.co for v in me.vertices])
UV = np.zeros((len(P), 2))
for loop in me.loops:
    UV[loop.vertex_index] = me.uv_layers.active.data[loop.index].uv
COL = px[(UV[:, 1] % 1 * (H - 1)).astype(int), (UV[:, 0] % 1 * (W - 1)).astype(int), :3]
sick = me.attributes.new('_sick', 'FLOAT', 'POINT')
ash = me.attributes.new('_ash', 'FLOAT', 'POINT')
teal = (COL[:, 1] > COL[:, 0] + .08) & (COL[:, 2] > COL[:, 0] + .05)
pale = (COL.min(1) > .7) & (COL.max(1) - COL.min(1) < .1)
noise = np.sin(P[:, 0] * .9) * np.sin(P[:, 1] * 1.3 + P[:, 2] * .7)
for i in range(len(P)):
    sick.data[i].value = float(teal[i] and noise[i] > .35)
    ash.data[i].value = float(pale[i] and P[i][2] > 0)

# --- the skeleton (Rigged makes the body 1 tall; every point here is in metres) ----------------------------------------------
zs = P[:, 2]
low, high = float(zs.min()), float(zs.max())
TALL = high - low
print('TALL', round(TALL, 3))
u = lambda p: tuple((np.array(p, float) - (0, 0, low)) / TALL)
HEAD_C = CORNER + Vector((-1.5, 0, .8))
BONES = [('Root', u(CUT + Vector((0, 0, -1))), u(CUT), None),
         ('Neck1', u(CUT), u(CUT.lerp(HEAD_C, .5)), 'Root'), ('Neck2', u(CUT.lerp(HEAD_C, .5)), u(HEAD_C), 'Neck1'),
         ('Head', u(HEAD_C), u(HEAD_C + Vector((3, 0, 0))), 'Neck2'), ('Jaw', u(CORNER), u(CORNER + Vector((3.5, 0, -.4))), 'Head')]
for j in range(SPINES):
    k0 = int(np.searchsorted(arc, SPINE_AT[j]))
    k1 = min(int(np.searchsorted(arc, SPINE_AT[j + 1])), RINGS - 1)
    BONES.append((f'Spine{j + 1}', u(path[min(k0, RINGS - 1)]), u(path[k1]), 'Root' if j == 0 else f'Spine{j}'))
BONES.append(('TailFin', u(path[-1]), u(path[-1] - frame[-1][1] * 2), f'Spine{SPINES}'))
body.data.update()
fig = Rigged(body, 'Tide', triangles=99999, bones=BONES, rigid='keep')
H_ = TALL


def tpose(neck=(0, 0), head=(0, 0, 0), jaw=0, wave=0.0, phase=0.0, coil=0.0, at=(0, 0, 0)):
    """Degrees and metres. neck: (raise, turn) of the neck; head: (roll, nod, turn); jaw opens the mouth (0 the scan's
    half-open, -15 closed with the corners down, 45 more is 70 degrees); wave: a swimming S down the spine at phase;
    coil: each spine bone turns this much more than the last (a coil on the floor)."""
    turns = {'Neck1': (0, -neck[0] * .5, neck[1] * .5), 'Neck2': (0, -neck[0] * .5, neck[1] * .5), 'Head': head,
             'Jaw': (0, jaw, 0)}
    for j in range(SPINES):
        turns[f'Spine{j + 1}'] = (0, 0, coil + wave * math.sin(2 * math.pi * (phase - j / 8)))
    return dict(turns=turns, at=tuple(c / H_ for c in at))


REST = tpose(jaw=-15)
fig.clip('Swim', 2.4, [(s, tpose(jaw=-15, wave=9, phase=s, neck=(0, 6 * math.sin(2 * math.pi * s)))) for s in np.linspace(0, 1, 8, endpoint=False)], loop=True)
fig.clip('Coil', 4.0, [(0, tpose(jaw=-15, coil=16, neck=(10, 0))), (.5, tpose(jaw=-12, coil=16.5, neck=(14, 6), head=(0, -4, 0)))], loop=True)
fig.clip('BurstUp', 1.6, [(0, tpose(jaw=-15, neck=(-40, 0), at=(0, 0, -8))), (.5, tpose(jaw=10, neck=(30, 0), head=(0, -20, 0), at=(0, 0, 1))),
                          (1, tpose(jaw=0, neck=(20, 0), head=(0, -8, 0)))], hit=.45, done=.6, end=.95)
fig.clip('MouthOpen', 2.0, [(0, REST), (.4, tpose(jaw=45, neck=(12, 0), head=(0, -14, 0))), (1, tpose(jaw=46, neck=(13, 0), head=(0, -15, 0)))])
fig.clip('Bite', 1.0, [(0, REST), (.35, tpose(jaw=40, neck=(18, 0), head=(0, -16, 0))), (.5, tpose(jaw=-18, neck=(-6, 0), head=(0, 14, 0), at=(2, 0, 0))),
                       (1, REST)], hit=.5, done=.6, end=.9)
fig.clip('Hurt', .8, [(0, REST), (.3, tpose(jaw=20, neck=(16, -12), head=(10, -18, -10), wave=6)), (1, REST)])
fig.clip('Lift', 3.0, [(0, tpose(jaw=-15, neck=(40, 0), at=(0, 0, 6))), (.5, tpose(jaw=-15, neck=(41, 0), at=(0, 0, 6.2))), (1, tpose(jaw=-15, neck=(40, 0), at=(0, 0, 6)))], loop=True)
fig.clip('Healed', 3.0, [(0, REST), (.5, tpose(jaw=-5, neck=(30, 0), head=(0, -20, 0), wave=4)), (1, tpose(jaw=-8, neck=(32, 0), head=(0, -22, 0)))])
saddle = [round(float(c), 4) for c in u(Vector(SADDLE))]
fig.write(OUT, 'tide', {'tall': TALL, 'saddle': {'at': saddle, 'half': [round(float(h) / TALL, 4) for h in SADDLE_HALF]}},
          texture=2048, quality=82)
if __import__('os').environ.get('TIDE_PACK', '1') == '1':
    finish_glb(OUT)
