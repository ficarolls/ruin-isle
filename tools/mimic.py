"""Builds public/mimic.glb: the Mimic, the forest's dead tree that walks while nobody looks, our own Tripo model
moved here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/mimic.py -- mimic-rigged.glb public/mimic.glb

- mimic-rigged.glb: the rigged Mimic from Tripo Studio (rigged model 01a2b105-e782-764e-b5dc-cc09e64c0735, made from our
  own four views of the accepted picture of the new foes, Mixamo skeleton), exported as GLB and decoded from Meshopt
  first: npx @gltf-transform/cli copy mimic-rigged.meshopt.glb mimic-rigged.glb

A big foe of 6.4 m (about 7.5 m with his arms raised as boughs, among the dead trees): one skinned body `MimicBody` (one material, at most 3 000 triangles), its two eye slits in the dark hollow
marked (`_eyes`: the game lights them violet), and its motions: Tree (it stands as a tree, arms raised as branches,
stock still but for a sway in the wind), Wake (the tree comes alive: the branches drop to arms), Idle, Walk (it creeps
on its roots), Cross (both branch arms go up and back behind its crown, the wind-up anyone can read, then cut down
crosswise in an X), Sweep (one arm drawn far back low, then a long sweep at the legs), Hurt, Thrown (knocked over
backwards) and Death (it falls like a felled tree; the game turns it to ash). The blow table and its height are in
the scene's extras `mimic`.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but, calm, gait  # noqa: E402
import numpy as np  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]


def planes(fig):
    weathered(fig)
    calm(fig, 8)                                          # big calm planes of bark, no speckle
    hollow(fig)


def weathered(fig):
    """He passes for one of the forest's dead trees (isle-forest's `deadwood`): pale weathered wood, light #7a5433,
    dark #36210f in the cracks, no green at all. Every texel is mapped by its light and shade onto that ramp; violet
    lives only in his hollow."""
    image = fig.texture()
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    luma = px[..., :3] @ np.array([.3, .59, .11], dtype=np.float32)
    lo, hi = np.percentile(luma, 3), np.percentile(luma, 97)
    t = np.clip((luma - lo) / max(hi - lo, 1e-3), 0, 1)[..., None]
    dark, light = np.array((.21, .13, .08), dtype=np.float32), np.array((.48, .33, .20), dtype=np.float32)
    srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)   # the forest gave linear values
    px[..., :3] = srgb(dark) + (srgb(light) - srgb(dark)) * t
    image.pixels[:] = px.ravel()
    image.update()
    print('WEATHERED: dead wood on the whole texture')


def used_texels(body, w, h):
    """The texels his triangles cover (their boxes, generously)."""
    mask = np.zeros((h, w), bool)
    uv = body.data.uv_layers.active.data
    for poly in body.data.polygons:
        pts = np.array([uv[i].uv for i in poly.loop_indices]) * (w, h)
        x0, y0 = np.maximum(np.floor(pts.min(0)).astype(int) - 2, 0)
        x1, y1 = np.minimum(np.ceil(pts.max(0)).astype(int) + 2, (w - 1, h - 1))
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        inside = np.ones(gx.shape, bool)
        a, b, c = pts[0], pts[1], pts[2]
        sign = 1 if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0 else -1
        for p, q in ((a, b), (b, c), (c, a)):
            inside &= sign * ((q[0] - p[0]) * (gy - p[1]) - (q[1] - p[1]) * (gx - p[0])) >= -6 * np.hypot(q[0] - p[0], q[1] - p[1])
        mask[y0:y1 + 1, x0:x1 + 1] |= inside
    return mask


def hollow(fig):
    """A deep dark hollow in the upper trunk with two violet eyes in it: a clean insert, found by rays from the front
    (the deepest point of the trunk's face between .55 and .82 of his height). The eyes carry `_eyes` 1 (the game lights
    them from Wake and keeps them dark while he stands as a tree); hollow and eyes take the weights of the nearest bark.
    Their colours are two small patches painted into a corner of his texture."""
    import bmesh
    import bpy
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    from mathutils.kdtree import KDTree
    body = fig.body
    image = fig.texture()
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    # Patches of 40 texels in squares no triangle of his uses (40 apart: the texture is written at a quarter of its
    # size, and must not blend them into the bark).
    taken = used_texels(body, w, h)
    free, spots = [], []
    for y in range(0, h - 64, 16):
        for x in range(0, w - 64, 16):
            if not taken[y:y + 64, x:x + 64].any() and all(abs(y - a) >= 64 or abs(x - b) >= 64 for a, b in free):
                free.append((y, x))
    print('FREE squares of 64 texels:', len(free))
    for (y, x), colour in zip(free[:3], ((.03, .02, .03), (.62, .36, .95), (.58, .45, .33))):
        px[y + 16:y + 48, x + 16:x + 48, :3] = colour
        spots.append(((x + 32) / w, (y + 32) / h))
    assert len(spots) == 3, 'no free room in the texture'
    image.pixels[:] = px.ravel()
    image.update()
    dark, violet, bark = spots
    tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    hits = [tree.ray_cast(Vector((5, 0, z)), Vector((-1, 0, 0)), 10) for z in np.arange(.55, .82, .01)]
    hits = [h for h in hits if h[0]]
    p, n = min(hits, key=lambda h: h[0].x)[:2]
    out = Vector((1, 0, 0))
    up, across = Vector((0, 0, 1)), Vector((0, 1, 0))
    kd = KDTree(len(body.data.vertices))
    for v in body.data.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    bm = bmesh.new()
    bm.from_mesh(body.data)
    uv = bm.loops.layers.uv.active
    deform = bm.verts.layers.deform.active
    eyes_layer = bm.verts.layers.float.new('_eyes')      # every layer first: adding one moves the points
    bm.verts.ensure_lookup_table()
    original = list(bm.verts)

    def lens(centre, width, height, sink, colour, lit):
        ring = [bm.verts.new(centre + across * np.cos(a) * width / 2 + up * np.sin(a) * height / 2) for a in np.linspace(0, 2 * np.pi, 13)[:-1]]
        back, front = bm.verts.new(centre - out * sink), bm.verts.new(centre + out * .004)
        for q in range(12):
            for f in (bm.faces.new((ring[q], ring[(q + 1) % 12], front)), bm.faces.new((ring[(q + 1) % 12], ring[q], back))):
                for loop in f.loops:
                    loop[uv].uv = colour
        for v in ring + [back, front]:
            _, near, _ = kd.find(v.co)
            for g, wt in original[near][deform].items():
                v[deform][g] = wt
            v[eyes_layer] = lit
    c = p + out * .006
    lens(c, .075, .12, .05, dark, 0.0)                    # the hollow: dark, sunk into the trunk
    for s in (1, -1):                                     # two angry slits in it
        lens(c + out * .004 + across * s * .018 + up * .01, .026, .011, .004, violet, 1.0)
    # A flap of bark over the hollow while he stands as a tree, on a bone of its own (MimicLid) that shrinks it away.
    lid_group = body.vertex_groups.new(name='MimicLid')
    # It lies flush on the bark round the hollow (its rim laid onto the trunk, a gap under 2 cm at 6.4 m), a little
    # domed, and wears the bark's own texture: each of its points takes the texture place of the nearest bark.
    from mathutils.interpolate import poly_3d_calc
    trunk = list(bm.faces)                                # the trunk's faces, in the order the tree knows them

    def bark_patch(point):
        """The bark's own texture under a point and its texels per metre there: the trunk's face hit from in front."""
        hit, _, index, _ = tree.ray_cast(point + out * .2, -out, .5)
        f = trunk[index]
        weights = poly_3d_calc([l.vert.co for l in f.loops], hit)
        at = sum((l[uv].uv * w for l, w in zip(f.loops, weights)), Vector((0, 0)))
        (a0, a1, a2) = [l[uv].uv for l in f.loops[:3]]
        uv_area = abs((a1 - a0).x * (a2 - a0).y - (a1 - a0).y * (a2 - a0).x) / 2
        return at, (uv_area / max(f.calc_area(), 1e-9)) ** .5
    before = len(bm.verts)
    lens(c + out * .012, .1, .15, .012, bark, 0.0)
    bm.verts.ensure_lookup_table()
    flap = bm.verts[before:]
    centre_v, back_v = flap[-1], flap[-2]
    for v in flap[:-2]:
        hit = tree.ray_cast(v.co + out * .2, -out, .5)[0]
        if hit is not None:
            v.co = hit + out * .002
    rim = sum((v.co for v in flap[:-2]), Vector()) / 12
    centre_v.co = rim + out * .012
    back_v.co = rim - out * .02
    for v in flap:
        v[deform].clear()
        v[deform][lid_group.index] = 1.0
    # One even piece of the bark's texture laid flat over it (the texture places under it jump at the scan's seams).
    at, per = bark_patch(rim)
    for f in {f for v in flap for f in v.link_faces}:
        for loop in f.loops:
            d = loop.vert.co - rim
            loop[uv].uv = at + Vector((d.dot(across), d.dot(up))) * per
    lid = [v.index for v in flap]
    bm.to_mesh(body.data)
    bm.free()
    global LID_AT
    LID_AT = c + out * .012
    print('HOLLOW at', tuple(round(x, 3) for x in p))


LID_AT = None
fig = Figure(SOURCE, 'Mimic', triangles=2900, prepare=planes)


def add_lid_bone():
    """The flap's bone under the chest, its head at the hollow; every pose keys its size (`lid`: 1 shut, 0 gone)."""
    import bpy
    from mathutils import Vector
    bpy.context.view_layer.objects.active = fig.rig
    bpy.ops.object.mode_set(mode='EDIT')
    eb = fig.rig.data.edit_bones
    b = eb.new('MimicLid')
    head = fig.rig.matrix_world.inverted() @ LID_AT
    b.head, b.tail = head, head + Vector((0, 0, .05))
    b.parent = eb['mixamorig:Spine2']
    bpy.ops.object.mode_set(mode='OBJECT')
    fig.bones, fig.pose = fig.rig.data.bones, fig.rig.pose.bones
    fig.pose['MimicLid'].rotation_mode = 'QUATERNION'
    fig.scaled = {'MimicLid'}
    plain = fig.key

    def key(frame, lid=0.0, **pose):
        plain(frame, **pose)
        k = max(.01, lid)
        fig.pose['MimicLid'].scale = (k, k, k)
        fig.pose['MimicLid'].keyframe_insert('scale', frame=frame)
    fig.key = key


add_lid_bone()

import os  # noqa: E402
if os.environ.get('MIMIC_PROBE'):                         # which way each arm number turns this rig's arms
    for i, arm in enumerate(((0, 0, 0), (60, 0, 0), (-40, 0, 0), (0, 60, 0), (0, -40, 0), (0, 0, 60))):
        fig.clip(f'P{i}', .2, [(0, dict(lean=0, left=arm, right=arm, elbows=(0, 0)))])
    fig.write(OUT, 'mimic', {'tall': 6.4}, texture=256, quality=60, fingers=False)
    raise SystemExit

# This rig's numbers (probed): an arm's second number raises it to the side (+) or lets it hang (-), its third swings
# it in front of the body; its first does little here.
# Standing as a tree: both arms raised up into the crown and bent like boughs; upright, still.
TREE = dict(lid=1.0, lean=0, neck=-4, left=(0, 118, -10), right=(0, 118, -10), elbows=(-50, -50), curl=(-10, -10), drop=.0)
# Awake: the trunk bent forward over the hero, shoulders up, arms hanging long and heavy, hands at the knees.
READY = dict(lean=30, neck=-26, hips=.15, left=(0, -26, 14), right=(0, -26, 14), elbows=(-8, -8), curl=(40, 40), drop=.07,
             feet=((.06, .05, 0), (-.06, -.05, 0)), knees=(6, 6))
fig.clip('Tree', 4.0, [(0, TREE), (.5, but(TREE, tilt=3, left=(0, 114, -8), right=(0, 122, -12)))], loop=True)
fig.clip('Wake', .8, [(0, TREE), (.4, but(TREE, lean=12, left=(0, 60, 0), right=(0, 60, 0), neck=-14)), (1, READY)])
fig.clip('Idle', 2.4, [(0, READY), (.5, but(READY, lean=33, drop=.08, tilt=4, look=10))], loop=True)
gait(fig, 'Walk', 1.8, .2, .05, 30, .07, 0, .01, 10, -10, arms=(0, -26, 18), curl=(40, 40))
# Looked at: it freezes at once, back into a tree.
fig.clip('Freeze', .3, [(0, READY), (1, TREE)])

# Cross: both arms high over the crown, held for the tell (his outline doubles), then down crosswise in an X.
HIGH = but(READY, lean=-6, neck=-24, left=(0, 160, -15), right=(0, 160, -15), elbows=(-20, -20), drop=.02)
fig.clip('Cross', 1.8, [
    (0, READY),
    (.3, HIGH),
    (.5, but(HIGH, left=(0, 164, -18), right=(0, 164, -18))),
    (.58, but(READY, lean=34, neck=-10, left=(0, 10, 70), right=(0, 10, 70), elbows=(-10, -10), drop=.1,
              feet=((.14, .05, 0), (-.06, -.05, 0)))),
    (.7, but(READY, lean=38, neck=-8, left=(0, -4, 80), right=(0, -4, 80), elbows=(-10, -10), drop=.11,
             feet=((.14, .05, 0), (-.06, -.05, 0)))),
    (1, READY),
], hit=.56, done=.68, end=.88, hand='RightHand')

# Sweep: the right arm drawn far out and back low, then a long sweep across at the legs.
fig.clip('Sweep', 1.5, [
    (0, READY),
    (.4, but(READY, lean=20, twist=-40, right=(0, 40, -40), elbows=(-20, -20), drop=.1, feet=((.0, .05, 0), (-.12, -.05, 0)))),
    (.56, but(READY, lean=34, twist=40, right=(0, 0, 90), elbows=(-10, -10), drop=.14, feet=((.18, .05, 0), (-.06, -.05, 0)))),
    (.68, but(READY, lean=36, twist=46, right=(0, -6, 96), elbows=(-10, -10), drop=.14, feet=((.18, .05, 0), (-.06, -.05, 0)))),
    (1, READY),
], hit=.54, done=.66, end=.86, hand='RightHand')

fig.clip('Hurt', .5, [(0, READY), (.3, but(READY, lean=-14, neck=10, tilt=8, drop=.03)), (1, READY)])
fig.clip('Thrown', 1.2, [
    (0, READY),
    (.25, but(READY, lean=-40, neck=20, left=(40, 60, 0), right=(40, 60, 0), elbows=(-10, -10), drop=.05,
              feet=((.2, .05, .1), (.1, -.05, .14)))),
    (.6, but(READY, lean=-70, neck=30, left=(60, 80, 0), right=(60, 80, 0), elbows=(-10, -10), drop=.3,
             feet=((.3, .05, .1), (.25, -.05, .14)), floor=-1)),
    (1, but(READY, lean=-80, neck=20, left=(20, 70, 0), right=(20, 70, 0), elbows=(-10, -10), drop=.36,
            feet=((.35, .05, .02), (.3, -.05, .04)), floor=-1)),
])
# Death: it stiffens back into a tree and falls over like a felled trunk.
fig.clip('Death', 1.8, [
    (0, READY),
    (.3, but(TREE, lean=6, neck=0)),
    (.75, but(TREE, lean=60, neck=10, drop=.3, floor=-1)),
    (1, but(TREE, lean=80, neck=10, drop=.42, floor=-1)),
])

fig.write(OUT, 'mimic', {'tall': 6.4}, texture=512, quality=80, fingers=False, quantize=True)
