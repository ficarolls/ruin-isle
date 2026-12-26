"""Builds public/pip.glb: Pip, the forest's child who was playing hide-and-seek when the fire went out, our own Tripo
model moved here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/pip.py -- pip-rigged.glb public/pip.glb

- pip-rigged.glb: the rigged Pip from Tripo Studio (rigged model from base 01a2b12c-088a-77b2-a3a2-df797e799e07, made
  from our own four views of the accepted picture of the folk, Mixamo skeleton), exported as GLB and decoded from
  Meshopt first: npx @gltf-transform/cli copy pip-rigged.meshopt.glb pip-rigged.glb

A person: one skinned body `PipBody` (one material, at most 8 000 triangles) and his motions: Statue (asleep in ash,
crouched mid-game with a finger on his lips; the game greys him), Wake (he stretches, blinks and looks round), Idle
(he bobs on his toes and peers about), Talk (a whisper, a hand at his mouth), Shh (finger to lips, eyes wide), Giggle
(hands over his mouth, shoulders shaking), Hide (crouched small, hands over his face, peeping between his fingers), Run (a quick
scurry). His height is in the scene's extras `pip`.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but, gait  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
import bmesh  # noqa: E402
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402
from mathutils.kdtree import KDTree  # noqa: E402

TRIANGLES = 7600


def prepare(fig):
    """Welded before thinning (Tripo splits its points along the texture's seams, and thinning opened them into pale
    cracks over his hair, collar and arms), the texture padded 16 texels past every island, then his face made his:
    mischief, not a cross look."""
    body = fig.body
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(body.data)
    bm.free()
    fig.thin(TRIANGLES)
    pad(fig)
    face(fig)


def used(fig, w, h):
    mask = np.zeros((h, w), bool)
    uv = fig.body.data.uv_layers.active.data
    for poly in fig.body.data.polygons:
        pts = np.array([uv[i].uv for i in poly.loop_indices]) * (w, h)
        x0, y0 = np.maximum(np.floor(pts.min(0)).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(pts.max(0)).astype(int) + 1, (w - 1, h - 1))
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        inside = np.ones(gx.shape, bool)
        a, b, c = pts[0], pts[1], pts[2]
        sign = 1 if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0 else -1
        for p, q in ((a, b), (b, c), (c, a)):
            inside &= sign * ((q[0] - p[0]) * (gy - p[1]) - (q[1] - p[1]) * (gx - p[0])) >= -1.5 * np.hypot(q[0] - p[0], q[1] - p[1])
        mask[y0:y1 + 1, x0:x1 + 1] |= inside
    return mask


def pad(fig, rounds=16):
    image = fig.texture()
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb, have = px[..., :3], used(fig, w, h)
    for _ in range(rounds):
        acc, cnt = np.zeros_like(rgb), np.zeros((h, w), np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            acc += np.roll(rgb * have[..., None], (dy, dx), (0, 1))
            cnt += np.roll(have, (dy, dx), (0, 1))
        fill = ~have & (cnt > 0)
        rgb[fill] = acc[fill] / cnt[fill][:, None]
        have |= fill
    image.pixels[:] = px.ravel()
    image.update()


# Colours painted into a corner of his texture, for the face drawn over the scan's.
PAINT = {'white': (.97, .95, .92), 'iris': (.42, .24, .12), 'pupil': (.05, .03, .02), 'brow': (.30, .17, .09),
         'shine': (1, 1, 1), 'freckle': (.72, .40, .26)}


def face(fig):
    """Mischief: his brows go up and round, both pupils look to one side, his freckles show. Drawn as thin closed
    shapes just over the scan's face, on the head's weights (found by rays from the front onto its darkest spots, the
    scan's pupils)."""
    body = fig.body
    image = fig.texture()
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    spots = {}
    for i, (name, colour) in enumerate(PAINT.items()):
        px[h - 24:, i * 48:i * 48 + 24, :3] = colour       # 24 texels, 24 apart: the texture is halved when written
        spots[name] = ((i * 48 + 12) / w, (h - 12) / h)
    image.pixels[:] = px.ravel()
    image.update()
    tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    uvs = body.data.uv_layers.active.data
    zs = [v.co.z for v in body.data.vertices]
    top = max(zs)
    dark, seen = [], []
    lo_z = min(zs)
    for z in np.arange(lo_z + (top - lo_z) * .6, top, (top - lo_z) * .005):
        for y in np.arange(-.2, .2, .004):
            hit = tree.ray_cast(Vector((2, y, z)), Vector((-1, 0, 0)), 4)
            if not hit[0]:
                continue
            poly = body.data.polygons[hit[2]]
            u = np.mean([uvs[li].uv for li in poly.loop_indices], 0)
            c = px[int(u[1] % 1 * (h - 1)), int(u[0] % 1 * (w - 1)), :3]
            seen.append((c.max(), z, y, hit[0].x))
            if c.max() < .215 and .66 < z < .8 and abs(y) < .12:
                dark.append(np.array(hit[0]))
    seen.sort()
    print('PIP DARK hits', len(dark), 'of', len(seen), 'darkest', [tuple(round(float(x), 3) for x in t) for t in seen[:6]])
    dark = np.array(dark)
    eyes = [dark[dark[:, 1] > 0].mean(0), dark[dark[:, 1] < 0].mean(0)]
    # The scan's brows slope down to his nose (a cross look): painted out with the skin of his forehead.
    def texel(hit):
        poly = body.data.polygons[hit[2]]
        u = np.mean([uvs[li].uv for li in poly.loop_indices], 0)
        return int(u[1] % 1 * (h - 1)), int(u[0] % 1 * (w - 1))
    ez = float(eyes[0][2])
    skin_hit = tree.ray_cast(Vector((2, .0, ez + .03)), Vector((-1, 0, 0)), 4)
    sy, sx = texel(skin_hit)
    skin = px[sy, sx, :3].copy()
    erased = 0
    for z in np.arange(ez + .012, ez + .06, .002):
        for y in np.arange(-.1, .1, .002):
            hit = tree.ray_cast(Vector((2, y, z)), Vector((-1, 0, 0)), 4)
            if not hit[0] or hit[0].x < .1:
                continue
            ty, tx = texel(hit)
            c = px[ty, tx, :3]
            if c.max() < .42 and c[0] > c[2]:            # dark brown: a brow stroke (not his orange skin)
                px[max(ty - 5, 0):ty + 6, max(tx - 5, 0):tx + 6, :3] = skin
                erased += 1
    image.pixels[:] = px.ravel()
    image.update()
    print('BROWS painted out at', erased, 'spots; skin', skin.round(2))
    print('PIP EYES at', [e.round(3).tolist() for e in eyes])
    kd = KDTree(len(body.data.vertices))
    for v in body.data.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    bm = bmesh.new()
    bm.from_mesh(body.data)
    uv = bm.loops.layers.uv.active
    deform = bm.verts.layers.deform.active
    bm.verts.ensure_lookup_table()
    original = list(bm.verts)
    out, up = Vector((1, 0, 0)), Vector((0, 0, 1))

    def disc(centre, across, width, height, colour, lift, n=10, slant=0.0):
        ring = [bm.verts.new(centre + across * np.cos(a) * width / 2 + up * (np.sin(a) * height / 2 + slant * np.cos(a)))
                for a in np.linspace(0, 2 * np.pi, n + 1)[:-1]]
        hub, back = bm.verts.new(centre + out * lift), bm.verts.new(centre - out * .004)
        for q in range(n):
            for f in (bm.faces.new((ring[q], ring[(q + 1) % n], hub)), bm.faces.new((ring[(q + 1) % n], ring[q], back))):
                for loop in f.loops:
                    loop[uv].uv = spots[colour]
        for v in ring + [hub, back]:
            _, near, _ = kd.find(v.co)
            for g, wt in original[near][deform].items():
                v[deform][g] = wt
    size = abs(eyes[0][1] - eyes[1][1]) * .62           # an eye's width from the distance between them
    look = Vector((0, -1, 0))                            # both pupils to his right: up to something
    for e in eyes:
        c = Vector(e) + out * .002
        across = Vector((0, 1, 0))
        disc(c, across, size * .95, size * .82, 'white', .003, 12)
        disc(c + look * size * .17 + out * .002, across, size * .66, size * .7, 'iris', .002, 10)
        disc(c + look * size * .2 + out * .004, across, size * .32, size * .34, 'pupil', .002, 8)
        disc(c + look * size * .1 + up * size * .18 + out * .006, across, size * .14, size * .14, 'shine', .001, 6)
        # The brow: up and round, its inner end higher than the outer (mischief, not anger).
        side = 1 if e[1] > 0 else -1
        disc(c + up * size * .7 + out * .05, across, size * .9, size * .2, 'brow', .004, 10, slant=-side * size * .14)   # over the fringe
    for e in eyes:                                       # a few stronger freckles over each cheek
        for k in range(4):
            fy = e[1] * (1.25 + .12 * k) - (.006 if k % 2 else 0)
            hit = tree.ray_cast(Vector((2, fy, e[2] - size * (.95 + .18 * (k % 2)))), Vector((-1, 0, 0)), 4)
            if hit[0]:
                disc(Vector(hit[0]) + out * .003, Vector((0, 1, 0)), size * .09, size * .09, 'freckle', .001, 6)
    bm.to_mesh(body.data)
    bm.free()


fig = Figure(SOURCE, 'Pip', triangles=99999, prepare=prepare)

# Standing: weight on his toes, a little forward, ready to dash off; hands loose.
STAND = dict(lean=6, neck=-6, left=(12, -14, 8), right=(12, -14, 8), elbows=(-30, -30), curl=(20, 20), drop=.008)
# Shh: the right forefinger at his lips, the left hand on his knee, crouched a little, eyes wide (head forward).
SHH = dict(lean=14, neck=-4, nod=-6, left=(30, -10, 20), right=(70, 6, 40), elbows=(-30, -120), curl=(20, 70), thumbs=(0, 40),
           drop=.05, knees=(6, 6), feet=((.04, .03, 0), (-.04, -.03, 0)))
# Hide: crouched as small as he can, both hands over his face, peeping out between his fingers.
HIDE = dict(lean=16, neck=2, look=10, left=(74, 6, 44), right=(74, 6, 44), elbows=(-124, -124), curl=(-10, -10), drop=.2,
            knees=(14, 14), feet=((.05, .05, 0), (-.05, -.05, 0)))    # hands over his face, peeping between spread fingers

fig.clip('Statue', 2.0, [(0, but(SHH, drop=.06))], loop=True)
fig.clip('Wake', 2.2, [
    (0, but(SHH, drop=.06)),
    (.35, but(STAND, lean=-8, neck=-16, left=(150, 20, 0), right=(150, 20, 0), elbows=(-20, -20), curl=(0, 0), drop=0)),
    (.6, but(STAND, look=30, neck=-10)),
    (.8, but(STAND, look=-30, neck=-8)),
    (1, STAND),
])
fig.clip('Idle', 3.0, [
    (0, STAND),
    (.25, but(STAND, drop=.0, look=18, tilt=2)),
    (.5, but(STAND, drop=.016, look=0, lean=10)),
    (.75, but(STAND, drop=.0, look=-20, tilt=-2)),
], loop=True)
fig.clip('Talk', 2.4, [
    (0, but(STAND, right=(60, 0, 40), elbows=(-30, -110), curl=(20, 30), lean=10)),
    (.3, but(STAND, right=(62, 2, 44), elbows=(-30, -114), nod=6, lean=12)),
    (.6, but(STAND, right=(58, 0, 38), elbows=(-30, -106), nod=-3, look=8, lean=10)),
], loop=True)
fig.clip('Shh', 1.6, [(0, STAND), (.3, SHH), (.8, but(SHH, nod=-8)), (1, SHH)])
fig.clip('Giggle', 1.4, [
    (0, STAND),
    (.2, but(STAND, left=(70, 0, 40), right=(70, 0, 40), elbows=(-120, -120), curl=(30, 30), lean=14, nod=8)),
    (.4, but(STAND, left=(72, 0, 42), right=(72, 0, 42), elbows=(-122, -122), curl=(30, 30), lean=10, nod=2, tilt=4)),
    (.6, but(STAND, left=(70, 0, 40), right=(70, 0, 40), elbows=(-120, -120), curl=(30, 30), lean=16, nod=10, tilt=-4)),
    (.8, but(STAND, left=(72, 0, 42), right=(72, 0, 42), elbows=(-122, -122), curl=(30, 30), lean=10, nod=2)),
    (1, STAND),
])
fig.clip('Hide', 2.0, [(0, HIDE), (.5, but(HIDE, look=-6, neck=12)), (.75, but(HIDE, look=18, neck=6))], loop=True)
gait(fig, 'Run', .5, .3, .1, 16, .03, 40, .03, 8, -70, arms=(20, -10, 10), curl=(40, 40))

fig.write(OUT, 'pip', {'tall': 1.05})
