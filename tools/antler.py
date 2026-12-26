"""Builds public/antler.glb: Old Antler, guardian of the forest, a moose of braided roots whose back is a glade the hero
walks on. Our own Tripo body, reshaped, dressed and rigged here; his motions come from tools/antler_motion.py, which
also writes the rules' numbers (src/levels/isle/forest/antlerPath.js) from the same poses.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/antler.py -- antler-model.glb public/antler.glb

- antler-model.glb: Old Antler from Tripo Studio (model 01a2afa0-c4af-7489-8384-1729970e9c39, made from our own four
  views of the accepted concept, not rigged), exported as GLB and decoded from Meshopt first:
  npx @gltf-transform/cli copy antler.meshopt.glb antler-model.glb

What is done to Tripo's body, in metres (he looks down +X, his left is +Y, z up, his feet on z = 0):
- The scan is scaled so his back stands at the board's height; his torso is stretched 1.35 times along his length and
  widened a little (the concept's body is longer than the scan's), his legs are moved with it and made thicker.
- His head is grown 1.45 times, pushed forward and low on a short neck. Tripo set the antlers in the middle of his back:
  they are cut out and seated on his brow, grown, so their tips reach about 18 m.
- His back: the scan's moss top is pressed under our own turf, a mesh of its own with a tiling moss ground (the
  material `Turf`): within BOARD_GAP of the rules' board everywhere on it, tongues of moss hanging over his flanks.
- On the turf, made here (the material `Props`, vertex colours): four torch pillars, the forest's fire bowl, and the
  three root-spines of the sickness, each a closed piece over a closed stump of fresh wood.
"""
import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import antler_motion as motion  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
SOURCE, OUT = ARGS[:2]
STAGE = os.environ.get('ANTLER_STAGE', 'all')            # 'shape': the static body only, for looks

# --- measures (metres) --------------------------------------------------------------------------------------------
MIDDLE = -.07                   # the scan's x between its front and hind legs: the stretch is about here
STRETCH, WIDEN = 1.35, 1.24
TORSO_END = .36                 # the scan's x where the head begins: beyond it everything only moves with the stretch
LEG_TOP, LEG_LOW = .42, .29     # the scan's heights where a leg blends into the torso
THICKER = 1.22                  # the legs, about their own columns
LEGS_LONGER = 1.25
HEAD_GROW, HEAD_PUSH = 1.85, (2.2, 0.0, -1.4)
HEAD_FROM, HEAD_TO = 4.6, 7.4   # metres along x where the head's grow fades in (the neck between)
HEAD_PIVOT = (6.4, 0.0, 7.4)
ANTLER_GROW, ANTLER_UP, ANTLER_OUT = 2.0, 10, 0      # the blades grown about their roots, turned up by degrees
TRIANGLES = 9800                # the scan's share of the 15 000 a guardian may have

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=SOURCE)
for o in list(bpy.data.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o)
body = next(o for o in bpy.data.objects if o.type == 'MESH')
body.name = body.data.name = 'AntlerBody'
body.data.transform(body.matrix_world)
body.matrix_world = Matrix()


def coords(obj):
    n = len(obj.data.vertices)
    co = np.empty(n * 3)
    obj.data.vertices.foreach_get('co', co)
    return co.reshape(n, 3)


def set_coords(obj, co):
    obj.data.vertices.foreach_set('co', co.ravel())
    obj.data.update()


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


# Its own units: feet on z = 0, 1 tall (Tripo's glTF already looks down +X once Blender has turned it z-up).
co = coords(body)
co[:, 2] -= co[:, 2].min()
co /= co[:, 2].max()
set_coords(body, co)


# --- the antlers out of his back -------------------------------------------------------------------------------------
def antler_mask(co):
    x, y, z = co.T
    ay = np.abs(y)
    # The blades grow out of the sides of his back: what stands outside the torso's round (about y = 0, z = .56 in the
    # scan's units, radius .33) in the band where they are; never the moss of the back itself.
    return (np.hypot(y, z - .56) > .335) & (z > .5) & (x > -.34) & (x < .07)


def split_off(obj, mask, name):
    """Moves the faces whose points are all in mask into a new object."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    faces = [f for f in bm.faces if all(mask[v.index] for v in f.verts)]
    keep = obj.data.copy()
    piece = bpy.data.objects.new(name, keep)
    scene.collection.objects.link(piece)
    bm2 = bmesh.new()
    bm2.from_mesh(keep)
    bm2.faces.ensure_lookup_table()
    gone = {f.index for f in faces}
    bmesh.ops.delete(bm2, geom=[f for f in bm2.faces if f.index not in gone], context='FACES')
    bm2.to_mesh(keep)
    bm2.free()
    bmesh.ops.delete(bm, geom=faces, context='FACES')
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    # The holes the blades leave in his flanks are closed; each new corner takes the texture place its point already
    # has in the old faces round it.
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    uv = bm.loops.layers.uv.active
    old = set(bm.faces)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    new = [f for f in bm.faces if f not in old]
    bmesh.ops.triangulate(bm, faces=new)
    for f in (f for f in bm.faces if f not in old):
        for loop in f.loops:
            other = next((l for l in loop.vert.link_loops if l.face in old), None)
            if other:
                loop[uv].uv = other[uv].uv
    print('FILLED', len(new), 'holes in', obj.name)
    bm.to_mesh(obj.data)
    bm.free()
    return piece


_scan = coords(body)
_mask = antler_mask(_scan)
_ring = _mask & (np.hypot(_scan[:, 1], _scan[:, 2] - .56) < .36)
ATTACH = {side: _scan[_ring & (_scan[:, 1] * side > 0)].mean(0) for side in (1, -1)}   # scan units, scaled below
antlers = split_off(body, _mask, 'Antlers')


def islands(obj):
    """Points grouped by connection: a list of index arrays."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    seen, out = set(), []
    for start in bm.verts:
        if start.index in seen:
            continue
        group, todo = [], [start]
        seen.add(start.index)
        while todo:
            v = todo.pop()
            group.append(v.index)
            for e in v.link_edges:
                o = e.other_vert(v)
                if o.index not in seen:
                    seen.add(o.index)
                    todo.append(o)
        out.append(np.array(group))
    bm.free()
    return out


# --- the torso stretched, the legs moved and thickened -----------------------------------------------------------------
def along(x):
    """The scan's x -> stretched x (still in its units)."""
    inside = np.clip(x, -10, TORSO_END)
    out = MIDDLE + (inside - MIDDLE) * STRETCH
    return out + np.maximum(x - TORSO_END, 0)


def reshape(co):
    x, y, z = co.T
    torso = np.stack([along(x), y * WIDEN, z], 1)
    legs = torso.copy()
    w = np.zeros(len(co))
    feet = co[co[:, 2] < .06]
    for sx in (1, -1):
        for sy in (1, -1):
            f = feet[(np.sign(feet[:, 0] - MIDDLE) == sx) & (np.sign(feet[:, 1]) == sy)]
            cx, cy = f[:, 0].mean(), f[:, 1].mean()
            near = np.hypot(x - cx, y - cy)
            mine = (np.sign(x - MIDDLE) == sx) & (np.sign(y) == sy) & (near < .2)
            k = mine * smooth((LEG_TOP - z) / (LEG_TOP - LEG_LOW))
            moved = np.stack([along(np.array([cx]))[0] + (x - cx) * THICKER, cy * WIDEN + (y - cy) * THICKER, z], 1)
            legs[mine] = moved[mine]
            w = np.maximum(w, k)
    return torso * (1 - w[:, None]) + legs * w[:, None]


def longer_legs(co):
    """The legs 1.15 times as long: under LEG_TOP heights grow, above it everything rises by the same."""
    z = co[:, 2]
    co[:, 2] = np.where(z < LEG_TOP, z * LEGS_LONGER, z + LEG_TOP * (LEGS_LONGER - 1))
    return co


shaped = longer_legs(reshape(coords(body)))
core = shaped[(np.abs(shaped[:, 0] - MIDDLE) < .35) & (np.abs(shaped[:, 1]) < .2)]
BACK = float(np.percentile(core[:, 2], 99))              # the scan's back top, now
SCALE = (motion.BOARD['centre'][2] - .15) / BACK
print('BACK', round(BACK, 3), 'SCALE', round(SCALE, 2))
set_coords(body, shaped * SCALE)
set_coords(antlers, coords(antlers) * SCALE)
ATTACH = {k: v * SCALE for k, v in ATTACH.items()}


def lift_back(co):
    """The torso grows upward until its back meets the board from below: the scan's back is lower in the middle than
    the 99th percentile says. Only above the belly, fading in to the top."""
    tb = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    cx, _, cz = motion.BOARD['centre']
    tops = []
    for u in np.linspace(-6, 6, 9):
        for w in np.linspace(-3, 3, 5):
            hit = tb.ray_cast(Vector((cx + u, w, 40)), Vector((0, 0, -1)), 60)
            if hit[0]:
                tops.append(hit[0].z)
    top = float(np.median(tops))
    lift = cz - .25 - top
    belly = 4.6
    k = smooth((co[:, 2] - belly) / (top - belly))
    under = np.abs(co[:, 0] - cx) < motion.BOARD['half'][0] + 3
    co[:, 2] += lift * k * under
    print('LIFT back from', round(top, 2), 'by', round(lift, 2))
    return co


def grow_head(co):
    """The head grown about HEAD_PIVOT and pushed forward and low, fading in along the neck."""
    p = np.array(HEAD_PIVOT)
    # Never the front legs, which stand under the neck: only what is over the chest's underside.
    w = (smooth((co[:, 0] - HEAD_FROM) / (HEAD_TO - HEAD_FROM)) * smooth((co[:, 2] - 3.6) / 1.6))[:, None]
    moved = p + (co - p) * HEAD_GROW + np.array(HEAD_PUSH)
    return co * (1 - w) + moved * w


set_coords(body, grow_head(coords(body)))
set_coords(body, lift_back(coords(body)))
_top = coords(body)
_top = _top[(_top[:, 2] > motion.BOARD['centre'][2] - 1.2) & (_top[:, 0] < 7.5)]
print('TOP of the back: x', _top[:, 0].min().round(2), _top[:, 0].max().round(2), 'y', _top[:, 1].min().round(2), _top[:, 1].max().round(2))


# --- the antlers on his brow -----------------------------------------------------------------------------------------
def seat_antlers():
    co = coords(body)
    head = co[co[:, 0] > co[:, 0].max() - 3.5]              # the front 3.5 m: the head itself
    top = head[np.argmax(head[:, 2])]
    brow_x = top[0]
    out = []
    a = coords(antlers)
    sides = {side: a[:, 1] * side > 0 for side in (1, -1)}   # chosen before either blade moves
    for side in (1, -1):
        mine = sides[side]
        root = ATTACH[side]                                   # where the blade grew out of his side
        target = np.array((brow_x - .6, side * 2.4, top[2] - .6))
        # Turned outward about the upright (their palms open to the sides) and tipped out a little.
        r = np.array(Matrix.Rotation(math.radians(-ANTLER_UP * side), 3, 'X') @ Matrix.Rotation(math.radians(ANTLER_OUT * side), 3, 'Z'))
        # (Rx(-a) tips a blade's top away from the middle: its palm opens outward and up, as in the concept.)
        a[mine] = target + (r @ ((a[mine] - root) * ANTLER_GROW).T).T
    set_coords(antlers, a)
    for side in (1, -1):
        target = np.array((brow_x - .6, side * 2.4, top[2] - .6))
        out.append((side, target))
    print('ANTLER ROOTS', [(s, t.round(2).tolist()) for s, t in out], 'tips z', round(float(coords(antlers)[:, 2].max()), 2))
    return out


ROOTS_AT = seat_antlers()


def measure():
    """Where his feet, chest, head and muzzle are: tools/antler_motion.py's skeleton is set from these."""
    co = coords(body)
    low = co[co[:, 2] < .4]
    split = (low[:, 0].max() + low[:, 0].min()) / 2
    for sx, end in ((1, 'F'), (-1, 'H')):
        for sy, side in ((1, 'L'), (-1, 'R')):
            f = low[(np.sign(low[:, 0] - split) == sx) & (np.sign(low[:, 1]) == sy)]
            print('FOOT', end + side, f[:, 0].mean().round(2), f[:, 1].mean().round(2), 'radius', np.hypot(f[:, 0] - f[:, 0].mean(), f[:, 1] - f[:, 1].mean()).max().round(2))
    front = co[co[:, 0] > co[:, 0].max() - .5]
    print('MUZZLE', front.mean(0).round(2), 'HEAD top', co[co[:, 0] > co[:, 0].max() - 3.5][:, 2].max().round(2))
    for x in (4, 5, 6, 7, 8, 9, 10):
        sl = co[np.abs(co[:, 0] - x) < .3]
        print('SLICE x', x, 'z', sl[:, 2].min().round(2), sl[:, 2].max().round(2))


measure()


# --- the scan thinned -------------------------------------------------------------------------------------------------
def thin(obj, triangles):
    # Tripo splits its points along the texture's seams; joined first, thinning cannot open the seams into cracks.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(obj.data)
    bm.free()
    bpy.context.view_layer.objects.active = obj
    now = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    if now > triangles:
        mod = obj.modifiers.new('Thin', 'DECIMATE')
        mod.ratio, mod.use_collapse_triangulate = triangles / now, True
        bpy.ops.object.modifier_apply(modifier='Thin')
    print('TRIANGLES', obj.name, now, '->', sum(len(p.vertices) - 2 for p in obj.data.polygons))


thin(body, TRIANGLES)
thin(antlers, 1500)


# --- the turf: the rules' board drawn ------------------------------------------------------------------------------------
CX, _, CZ = motion.BOARD['centre']
HU, HW = motion.BOARD['half']
SKIRT = 1.0                     # beyond the board the turf rounds off over this


def hump(u, w):
    """The moss's gentle hump over the board, at most BOARD_GAP - .03 off it; it also rises toward the neck bank."""
    a = np.clip(1 - (u / (HU + 1)) ** 2, 0, 1) * np.clip(1 - (w / (HW + 1)) ** 2, 0, 1)
    ripple = .03 * np.sin(u * .9 + w * .4) * np.cos(w * 1.1 - u * .3)
    return (motion.BOARD_GAP - .05) * a + ripple


def outline(u, w):
    """How far outside the board's rounded rectangle (u, w) lies: < 0 inside."""
    qu, qw = np.abs(u) - (HU - 1.2), np.abs(w) - (HW - 1.2)
    return np.hypot(np.maximum(qu, 0), np.maximum(qw, 0)) + np.minimum(np.maximum(qu, qw), 0) - 1.2


bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())


def skin_below(x, y, top):
    """The body's highest surface under (x, y), or None."""
    hit = bvh.ray_cast(Vector((x, y, top)), Vector((0, 0, -1)), 30)
    return hit[0].z if hit[0] else None


def make_turf():
    rng = np.random.default_rng(5)
    missed = [0]
    step = .7
    us = np.arange(-HU - SKIRT - 1.6, HU + SKIRT + 3.2, step)
    ws = np.arange(-HW - SKIRT - 1.6, HW + SKIRT + 1.6 + 1e-6, step)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    grid = {}
    for i, u in enumerate(us):
        for j, w in enumerate(ws):
            d = outline(u, w)
            x, y = CX + u, w
            if d <= 0:
                z = CZ + hump(u, w)
            else:
                # Rolling off: over SKIRT the moss bends down onto his flank, then hangs on it in tongues.
                ang = math.atan2(w, u)
                tongue = SKIRT + .8 + .9 * math.sin(ang * 7 + 1.3) * math.sin(ang * 3) + .4 * rng.random()
                if d > tongue:
                    continue
                skin = skin_below(x, y, CZ + 6)
                if skin is None:
                    missed[0] += 1
                    continue
                edge = CZ + hump(u, w) - 1.1 * smooth(np.array(d / SKIRT)).item() ** 1.3
                z = max(skin + .12, min(edge, CZ + hump(u, w)))
                if d > SKIRT:
                    z = skin + .10
            # The neck bank: ahead of the board the moss rises up to 1.4 m over his shoulders.
            bank = smooth(np.array((u - HU + .4) / 2.2)).item() * (1 - smooth(np.array((u - HU - 2.6) / 1.4)).item())
            z += 1.4 * bank * max(0, 1 - (w / (HW + .5)) ** 2)
            grid[i, j] = bm.verts.new((x, y, z))
    for (i, j), v in grid.items():
        quad = [grid.get(k) for k in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
        if all(quad):
            f = bm.faces.new(quad)
            for loop in f.loops:
                p = loop.vert.co
                loop[uv].uv = (p.x / 4.0, p.y / 4.0)        # the ground tiles every 4 m
    # A lip: the turf's free edge turns down and under, 0.7 m, so from the side it reads as a thick mat of moss
    # lying on him, never as a sheet.
    edges = [e for e in bm.edges if e.is_boundary]
    new = bmesh.ops.extrude_edge_only(bm, edges=edges)['geom']
    centre = Vector((CX, 0, CZ))
    for v in (g for g in new if isinstance(g, bmesh.types.BMVert)):
        inward = (centre - v.co)
        inward.z = 0
        v.co += inward.normalized() * .35 + Vector((0, 0, -.75))
    for f in bm.faces:
        for loop in f.loops:
            p = loop.vert.co
            loop[uv].uv = (p.x / 4.0, (p.y + (CZ - p.z) * .7) / 4.0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new('Turf')
    bm.to_mesh(me)
    bm.free()
    turf = bpy.data.objects.new('Turf', me)
    scene.collection.objects.link(turf)
    print('TURF', len(me.polygons), 'triangles;', missed[0], 'skirt points found no body under them')
    return turf


turf = make_turf()


def press_under(turf):
    """The scan's moss top inside the turf is pressed under it, so nothing of it pierces the turf."""
    tb = BVHTree.FromObject(turf, bpy.context.evaluated_depsgraph_get())
    co = coords(body)
    moved = 0
    for i, p in enumerate(co):
        hit = tb.ray_cast(Vector((p[0], p[1], p[2] + 8)), Vector((0, 0, -1)), 30)
        if hit[0] and p[2] > hit[0].z - .15:
            co[i, 2] = hit[0].z - .15
            moved += 1
    set_coords(body, co)
    print('PRESSED', moved, 'points under the turf')


press_under(turf)

# --- colours -----------------------------------------------------------------------------------------------------------
MOSS = np.array([(.30, .46, .12), (.50, .68, .20), (.70, .82, .32)])     # dark, middle, light: the concept's warm green


def periodic_noise(size, scale, rng):
    """Tiling noise: white noise filtered in frequency, so its two ends meet; 0..1."""
    f = np.fft.fft2(rng.standard_normal((size, size)))
    k = np.fft.fftfreq(size)[:, None] ** 2 + np.fft.fftfreq(size)[None, :] ** 2
    f *= np.exp(-k * (size / scale) ** 2)
    n = np.real(np.fft.ifft2(f))
    return (n - n.min()) / (n.max() - n.min())


def ramp(t, colours):
    t = np.clip(t, 0, 1)[..., None] * (len(colours) - 1)
    i = np.minimum(t.astype(int), len(colours) - 2)
    a, b = colours[i[..., 0]], colours[i[..., 0] + 1]
    return a + (b - a) * (t - i)


def turf_image(size=1024):
    """The turf's ground, 4 m a tile: soft clumps of moss in big calm shapes, darker hollows between, a few tiny pale
    seed heads; no outlines, no speckle (the island's look: big planes, few details)."""
    rng = np.random.default_rng(21)
    big, mid, small = periodic_noise(size, 6, rng), periodic_noise(size, 18, rng), periodic_noise(size, 60, rng)
    clumps = np.clip((mid - .45) * 3.2, 0, 1)
    clumps = clumps * clumps * (3 - 2 * clumps)
    tone = .30 + .32 * big + .30 * clumps + .08 * small
    rgb = ramp(tone, MOSS)
    seeds = (periodic_noise(size, 160, rng) > .82) & (clumps > .6)
    rgb[seeds] = rgb[seeds] * .6 + np.array((.86, .84, .55)) * .4
    image = bpy.data.images.new('TurfGround', size, size)
    image.pixels[:] = np.concatenate([rgb, np.ones((size, size, 1))], 2).astype(np.float32).ravel()
    image.pack()
    return image


def recolour_moss(obj):
    """The scan's dark olive moss takes the turf's warm green, its pattern calmed: green pixels keep their light and
    shade, mapped onto MOSS."""
    image = next(n for n in obj.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE').image
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = px[..., :3]
    top, low = rgb.max(-1), rgb.min(-1)
    green = (rgb[..., 1] > rgb[..., 0] * 1.02) & (rgb[..., 1] > rgb[..., 2] * 1.2) & (top - low > .08)
    k = green.astype(np.float32)
    for _ in range(3):                                  # soft edges: the bark meets the moss without a fringe
        k = (k + np.roll(k, 1, 0) + np.roll(k, -1, 0) + np.roll(k, 1, 1) + np.roll(k, -1, 1)) / 5
    luma = rgb @ np.array([.3, .59, .11], dtype=np.float32)
    lo, hi = np.percentile(luma[green], 5), np.percentile(luma[green], 95)
    t = np.clip((luma - lo) / max(hi - lo, 1e-3), 0, 1) * .75 + .2
    rgb[:] = rgb * (1 - k[..., None]) + ramp(t, MOSS).astype(np.float32) * k[..., None]
    image.pixels[:] = px.ravel()
    image.update()
    print('MOSS recoloured on', round(float(green.mean()), 3), 'of the texture')


def bleed(obj, rounds=12):
    """Pixels no triangle of the mesh uses take their used neighbours' colour, round after round: a thinned mesh
    samples a little past its islands' edges, and Tripo's empty background showed there as white cracks."""
    image = next(n for n in obj.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE').image
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    used = np.zeros((h, w), bool)
    uv = obj.data.uv_layers.active.data
    for poly in obj.data.polygons:
        pts = np.array([uv[i].uv for i in poly.loop_indices]) * (w, h)
        x0, y0 = np.floor(pts.min(0)).astype(int) - 1
        x1, y1 = np.ceil(pts.max(0)).astype(int) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, w - 1), min(y1, h - 1)
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        inside = np.ones(gx.shape, bool)
        a, b, c = pts[0], pts[1], pts[2]
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        sign = 1 if area >= 0 else -1
        for p, q in ((a, b), (b, c), (c, a)):
            inside &= sign * ((q[0] - p[0]) * (gy - p[1]) - (q[1] - p[1]) * (gx - p[0])) >= -1.5 * np.hypot(q[0] - p[0], q[1] - p[1])
        used[y0:y1 + 1, x0:x1 + 1] |= inside
    rgb = px[..., :3]
    have = used.copy()
    for _ in range(rounds):
        acc, cnt = np.zeros_like(rgb), np.zeros((h, w), np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            m = np.roll(have, (dy, dx), (0, 1))
            acc += np.roll(rgb * have[..., None], (dy, dx), (0, 1))
            cnt += m
        fill = ~have & (cnt > 0)
        rgb[fill] = acc[fill] / cnt[fill][:, None]
        have |= fill
    image.pixels[:] = px.ravel()
    image.update()
    print('BLED', obj.name, round(float(used.mean()), 3), 'of the texture used')


bleed(body)
bleed(antlers)
recolour_moss(body)
recolour_moss(antlers)


def material(name, image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 1
    if image:
        tex = m.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image = image
        m.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    else:
        attr = m.node_tree.nodes.new('ShaderNodeVertexColor')
        attr.layer_name = 'Col'
        m.node_tree.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    return m


turf.data.materials.append(material('Turf', turf_image()))


# --- the things on his back (vertex colours) -----------------------------------------------------------------------------
STONE = (.66, .64, .61)          # the pale cool stone of the ruins
STONE_DARK = (.46, .44, .43)
GOLD = (.86, .64, .24)           # sacred fire's metal: the ring on each torch, the bowl's rim
BARK = (.42, .26, .16)          # his wood, as the texture's middle tone
SICK = (.17, .10, .22)           # the sickness: black-violet thorn wood
SICK_GLOW = (.55, .32, .85)
FRESH = (.86, .74, .52)          # fresh wood inside a stump
FERN = (.36, .58, .18)
CAP = (.86, .52, .20)            # the mushrooms' orange
SPORE = (.95, .88, .70)


class Props:
    """One mesh of flat-shaded little things, each with a vertex colour and a piece number (0 none, 1-3 the roots,
    -1..-3 their stumps)."""

    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.color.new('Col')
        self.piece = self.bm.verts.layers.float.new('_piece')
        self.sick = self.bm.verts.layers.float.new('_sick')

    def face(self, pts, colour, piece=0, sick=0.0):
        vs = []
        for p in pts:
            v = self.bm.verts.new(p)
            v[self.piece], v[self.sick] = piece, sick
            vs.append(v)
        f = self.bm.faces.new(vs)
        for loop in f.loops:
            loop[self.col] = (*colour, 1)
        return f

    def solid(self, rings, colours, piece=0, sick=None, cap_top=True, cap_low=True, top_colour=None):
        """A closed tube through rings of points (each a list of the same length), bottom first."""
        n = len(rings[0])
        for k in range(len(rings) - 1):
            c = colours[min(k, len(colours) - 1)]
            s = sick[k] if sick else 0.0
            for i in range(n):
                j = (i + 1) % n
                self.face((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]), c, piece, s)
        if cap_low:
            self.face(list(reversed(rings[0])), colours[0], piece, sick[0] if sick else 0.0)
        if cap_top:
            self.face(rings[-1], top_colour or colours[-1], piece, sick[-1] if sick else 0.0)

    def mesh(self, name):
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        obj = bpy.data.objects.new(name, me)
        scene.collection.objects.link(obj)
        print(name.upper(), len(me.polygons), 'faces')
        return obj


def ground_at(u, w):
    """The turf's top under a place of the board (board frame), in his frame."""
    return np.array((CX + u, w, CZ + hump(np.array(u), np.array(w)).item()))


def ring(centre, radius, n, twist=0.0, squash=1.0, z_axis=(0, 0, 1)):
    c = np.asarray(centre, float)
    zx = np.asarray(z_axis, float) / np.linalg.norm(z_axis)
    ax = np.cross(zx, (0, 1, 0)) if abs(zx[1]) < .9 else np.cross(zx, (1, 0, 0))
    ax /= np.linalg.norm(ax)
    ay = np.cross(zx, ax)
    return [tuple(c + radius * (math.cos(twist + 2 * math.pi * i / n) * ax + squash * math.sin(twist + 2 * math.pi * i / n) * ay))
            for i in range(n)]


def torch_pillar(props, u, w, rng):
    """A short stone pillar, 1.8 m: a plinth, a shaft with cut corners and one recessed band, an overhanging cap with a
    shallow fire cup where the flame stands (motion.TORCHES), a gold ring carved on the face toward his head. Its
    stone is lighter on top and darker toward the moss, as the ruins are."""
    base = ground_at(u, w) - (0, 0, .25)
    lean = rng.normal(0, .015, 2)
    tone = lambda z: tuple(np.array(STONE_DARK) + (np.array(STONE) - np.array(STONE_DARK)) * min(1, z / 1.6))

    def at(z):
        return base + (lean[0] * z, lean[1] * z, z)
    profile = [(0, .78), (.22, .78), (.30, .6), (.85, .56), (.9, .5), (1.05, .5), (1.1, .56), (1.62, .54),
               (1.68, .7), (1.92, .7), (1.98, .62)]
    rings = [ring(at(z + .25 * (z > 0)), r, 8, twist=math.pi / 8) for z, r in profile]
    props.solid(rings, [tone(z) for z, _ in profile], top_colour=STONE)
    cup = at(2.25)
    props.solid([ring(cup - (0, 0, .02), .44, 8, twist=math.pi / 8), ring(cup - (0, 0, .16), .3, 8, twist=math.pi / 8)],
                [(.22, .20, .18)], cap_low=False, top_colour=(.30, .26, .22))
    face = at(1.35) + (.56, 0, 0)
    for a in range(10):
        a0, a1 = 2 * math.pi * a / 10, 2 * math.pi * (a + 1) / 10
        p = [face + (.015, .2 * math.cos(t), .2 * math.sin(t)) for t in (a0, a1)]
        q = [face + (.015, .12 * math.cos(t), .12 * math.sin(t)) for t in (a1, a0)]
        props.face([p[0], p[1], q[0], q[1]], GOLD)


def fire_bowl(props, rng):
    """The forest's own fire bowl in the middle of the glade: a wide stone dish on a short foot, its rim gold, cold
    pale ash inside, so from close by it reads as a bowl and never as a hole."""
    c = ground_at(*motion.BOWL[:2]) - (0, 0, .2)
    profile = [(.6, 0), (.5, .3), (1.0, .5), (1.2, .78), (1.16, .86)]
    rings = [ring(c + (0, 0, z), r, 12) for r, z in profile]
    props.solid(rings, [STONE_DARK, STONE, STONE, GOLD], cap_top=False)
    inner = [ring(c + (0, 0, .86), 1.16, 12), ring(c + (0, 0, .7), .8, 12)]
    props.solid(inner, [(.52, .49, .46)], cap_low=False, top_colour=(.6, .57, .53))


def burl(props, centre, radius, rng):
    """A knot of wood where an antler grows out of his brow: it closes the blade's open foot."""
    rings = []
    for k, (z, r) in enumerate(((-.6, .7), (-.2, 1.0), (.25, .95), (.6, .55))):
        rings.append(ring(np.asarray(centre) + (0, 0, z * radius), r * radius * (1 + .08 * rng.standard_normal()), 7, twist=k * .6))
    props.solid(rings, [BARK, (.44, .28, .17), (.48, .31, .19)], top_colour=(.48, .31, .19))


def root_spine(props, k, u, w, rng):
    """A root of the sickness grown out of his back: three black-violet thorn strands braided round each other up
    2.6 m, their seams glowing (`_sick`), thorns out of them. Its foot is cut by a plane at the stump's top over a closed
    stump of fresh wood: when the root burns and breaks away, the stump's flat top shows, pale inside a violet rim."""
    base = ground_at(u, w) - (0, 0, .35)
    stump_top = .6
    lean = np.array((rng.normal(0, .12), rng.normal(0, .12)))
    sections = 10

    def axis(t):
        z = stump_top + t * (motion.ROOT_TALL - stump_top)
        bend = np.array((math.sin(t * 2.2 + k) * .35, math.cos(t * 1.9 + k * 2) * .3)) * t + lean * z * .25
        return base + (bend[0], bend[1], z)
    for strand in range(3):
        rings, sick = [], []
        for i in range(sections):
            t = i / (sections - 1)
            a = strand * 2 * math.pi / 3 + t * 2.6 * math.pi + k
            spread = .34 * (1 - t) ** .9 + .02
            c = axis(t) + (math.cos(a) * spread, math.sin(a) * spread, 0)
            rings.append(ring(c, .24 * (1 - t) ** .8 + .025, 5, twist=a))
            sick.append(.35 + .65 * t)
        props.solid(rings, [SICK], piece=k, sick=sick)
    for j in range(4):
        t = .2 + .18 * j
        at = axis(t)
        a = rng.uniform(0, 2 * math.pi)
        out = np.array((math.cos(a), math.sin(a), .55))
        tip = at + out * (.95 - .15 * j)
        foot = ring(at + out * .15, .12, 3, z_axis=out)
        for i in range(3):
            props.face((foot[i], foot[(i + 1) % 3], tuple(tip)), SICK, piece=k, sick=1.0)
    # The stump: closed, flat-topped at the cut: a violet rim round fresh pale wood.
    low = [ring(base + (0, 0, z), .66 + .06 * z, 7, twist=k) for z in (-.3, stump_top)]
    props.solid(low, [BARK], piece=-k, cap_top=False)
    rim = ring(base + (0, 0, stump_top), .66 + .06 * stump_top, 7, twist=k)
    inner = ring(base + (0, 0, stump_top + .02), .5, 7, twist=k)
    for i in range(7):
        props.face((rim[i], rim[(i + 1) % 7], inner[(i + 1) % 7], inner[i]), SICK, piece=-k, sick=.6)
    props.face(inner, FRESH, piece=-k)


def dress_edges(props, rng):
    """Low stones, small ferns and orange mushrooms along the turf's edge: never on the board's walkable middle."""
    for i in range(46):
        side = rng.integers(4)
        t = rng.uniform(-1, 1)
        u, w = ((t * HU, HW - .5) if side == 0 else (t * HU, -HW + .5) if side == 1 else
                (HU - .5, t * HW) if side == 2 else (-HU + .5, t * HW))
        u += rng.normal(0, .3)
        w += rng.normal(0, .3)
        if outline(np.array(u), np.array(w)) > -.2 or skin_below(CX + u, w, CZ + 6) is None:
            continue
        g = ground_at(u, w)
        kind = rng.choice(['stone', 'fern', 'fern', 'mush'])
        if kind == 'stone':
            r = rng.uniform(.25, .5)
            rings = [ring(g + (0, 0, -.1), r, 5, twist=rng.uniform(0, 6)), ring(g + (0, 0, r * .55), r * .7, 5, twist=rng.uniform(0, 6))]
            props.solid(rings, [STONE_DARK, STONE])
        elif kind == 'fern':
            a0 = rng.uniform(0, 2 * math.pi)
            for f in range(3):
                a = a0 + f * 2.1
                d = np.array((math.cos(a), math.sin(a), 0))
                side_v = np.array((-d[1], d[0], 0)) * .12
                p0, p1, p2 = g, g + d * .5 + (0, 0, .45), g + d * 1.0 + (0, 0, .2)
                props.face((p0 - side_v, p1 - side_v * 1.4, p1 + side_v * 1.4, p0 + side_v), FERN)
                props.face((p1 - side_v * 1.4, tuple(p2), p1 + side_v * 1.4), FERN)
                props.face((p0 + side_v, p1 + side_v * 1.4, p1 - side_v * 1.4, p0 - side_v), FERN)
                props.face((p1 + side_v * 1.4, tuple(p2), p1 - side_v * 1.4), FERN)
        else:
            h = rng.uniform(.25, .45)
            props.solid([ring(g, .06, 4), ring(g + (0, 0, h), .05, 4)], [SPORE], cap_top=False)
            props.solid([ring(g + (0, 0, h - .04), .2, 6), ring(g + (0, 0, h + .1), .1, 6)], [CAP], top_colour=CAP)


def make_props():
    rng = np.random.default_rng(9)
    props = Props()
    for name, (u, w, _) in motion.TORCHES.items():
        torch_pillar(props, u, w, rng)
    fire_bowl(props, rng)
    for side, root in ROOTS_AT:
        burl(props, root + (0, 0, .2), 1.1, rng)
    for k, (name, (u, w, _)) in enumerate(motion.ROOTS.items(), 1):
        root_spine(props, k, u, w, rng)
    dress_edges(props, rng)
    obj = props.mesh('Props')
    obj.data.materials.append(material('Props'))
    for p in obj.data.polygons:
        p.use_smooth = False
    return obj


props = make_props()


if STAGE == 'shape':
    for o in bpy.data.objects:
        o.select_set(o.type == 'MESH')
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
    print('WROTE shape', OUT)
    sys.exit(0)


# --- the skeleton -----------------------------------------------------------------------------------------------------
# His bones are tools/antler_motion.py's: `Root` is the torso block (everything on his back rides it rigidly, so the
# board is one bone's), the neck and head, and per leg a thigh, a shin and a hoof.
REST = motion.solve(motion.STAND)


def antler_measures():
    """The antler points the rules read, from the built blades: each tip (highest point) and the lower edge, from the
    root to the farthest point out."""
    a = coords(antlers)
    for side, key in ((1, 'L'), (-1, 'R')):
        mine = a[a[:, 1] * side > 0]
        tip = mine[np.argmax(mine[:, 2])]
        out = mine[np.argmax(mine[:, 1] * side)]
        root = dict(ROOTS_AT)[side]
        motion.ANTLERS[key] = dict(root=tuple(root), tip=tuple(tip), low=(tuple(root + (0, 0, .3)), tuple(out)))
    print('ANTLER points', {k: (np.round(v['tip'], 2).tolist(), np.round(v['low'][1], 2).tolist()) for k, v in motion.ANTLERS.items()})


antler_measures()
BONES = [('Root', tuple(motion.PIVOT), tuple(motion.PIVOT + (3, 0, 0)), None),
         ('Neck', tuple(motion.NECK), tuple(motion.HEAD), 'Root'),
         ('Head', tuple(motion.HEAD), tuple(motion.MUZZLE), 'Neck')]
for k, leg in REST['legs'].items():
    BONES += [(f'Thigh{k}', tuple(leg['hip']), tuple(leg['knee']), 'Root'),
              (f'Shin{k}', tuple(leg['knee']), tuple(leg['ankle']), f'Thigh{k}'),
              (f'Hoof{k}', tuple(leg['ankle']), tuple(leg['sole']), f'Shin{k}')]


def weigh_body(co):
    """Weights of the scan's points: legs by height along each leg's column, head and neck by how far ahead they lie,
    the rest the torso's. Soft edges a metre wide, so the roots bend as one braid."""
    n = len(co)
    w = {name: np.zeros(n) for name, *_ in BONES}
    x, y, z = co.T
    taken = np.zeros(n)
    for k, leg in REST['legs'].items():
        fx, fy, _ = leg['sole']
        d = np.hypot(x - fx, y - fy)
        mine = smooth((2.7 - d) / .7) * smooth((7.6 - z) / 1.2)
        if k[0] == 'F':
            mine *= smooth((motion.NECK[0] + 1.6 - x) / 1.0)   # the jaw hangs near the front legs: never theirs
        knee = leg['knee'][2]
        hoof = smooth((1.2 - z) / .5)
        shin = smooth((knee + .5 - z) / 1.0) - hoof
        thigh = 1 - hoof - shin
        top = smooth((z - 5.6) / 1.6)                 # the thigh gives way to the torso at the top
        w[f'Hoof{k}'] += mine * hoof
        w[f'Shin{k}'] += mine * shin
        w[f'Thigh{k}'] += mine * thigh * (1 - top)
        w['Root'] += mine * thigh * top
        taken += mine
    rest = np.clip(1 - taken, 0, 1)
    head = smooth((x - (motion.HEAD[0] - .9)) / 1.8)
    neck = smooth((x - (motion.NECK[0] - 1.2)) / 2.4) * (1 - head)
    w['Head'] += rest * head
    w['Neck'] += rest * neck
    w['Root'] += rest * (1 - head - neck)
    return w


def skin(obj, weights):
    for name, values in weights.items():
        g = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
        for i in np.nonzero(values > .004)[0]:
            g.add([int(i)], float(values[i]), 'REPLACE')


def one_bone(obj, name):
    g = obj.vertex_groups.new(name=name)
    g.add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE')


# One mesh, three materials: the scan's (body and antlers), the turf's, the props'.
skin(body, weigh_body(coords(body)))
one_bone(antlers, 'Head')
one_bone(turf, 'Root')
pc = coords(props)
skin(props, {'Root': (pc[:, 0] <= motion.BOARD['centre'][0] + motion.BOARD['half'][0] + 1.0).astype(float),
             'Head': (pc[:, 0] > motion.BOARD['centre'][0] + motion.BOARD['half'][0] + 1.0).astype(float)})


def measured_gap():
    """How far the turf's top strays from the board's plane over the walkable rounded rectangle (rest pose; the turf
    rides one bone, so every frame is the same)."""
    co = coords(turf)
    u, w = co[:, 0] - CX, co[:, 1]
    hu, hw, r = HU, HW, motion.BOARD['corner']
    qu, qw = np.abs(u) - (hu - r), np.abs(w) - (hw - r)
    inside = np.hypot(np.maximum(qu, 0), np.maximum(qw, 0)) + np.minimum(np.maximum(qu, qw), 0) - r <= 0
    top = co[inside & (co[:, 2] > CZ - .5)]
    gap = float(np.abs(top[:, 2] - CZ).max())
    print('GAP drawn turf to board', round(gap, 3), 'm over', len(top), 'points')
    return gap


GAP = measured_gap()
assert GAP <= motion.BOARD_GAP, f'the turf strays {GAP:.3f} m from the board'

for o in (antlers, turf, props):
    o.select_set(True)
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
for p in body.data.polygons:
    p.use_smooth = p.material_index == 0

arm = bpy.data.armatures.new('Antler')
rig = bpy.data.objects.new('Antler', arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for name, head, tail, parent in BONES:
    b = arm.edit_bones.new(name)
    b.head, b.tail = Vector(head), Vector(tail)
    if parent:
        b.parent = arm.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
body.parent = rig
body.modifiers.new('Skin', 'ARMATURE').object = rig
for pb in rig.pose.bones:
    pb.rotation_mode = 'QUATERNION'
rig.animation_data_create()


# --- the clips: tools/antler_motion.py's poses on these bones -----------------------------------------------------------
def aligned(rest_dir, posed_dir, base):
    """A turn that takes base's turn of rest_dir onto posed_dir by the shortest way, after base."""
    a = base @ rest_dir
    a /= np.linalg.norm(a)
    b = posed_dir / np.linalg.norm(posed_dir)
    v, c = np.cross(a, b), float(a @ b)
    if np.linalg.norm(v) < 1e-8:
        return base
    k = np.array(((0, -v[2], v[1]), (v[2], 0, -v[0]), (-v[1], v[0], 0)))
    return (np.eye(3) + k + k @ k / (1 + c)) @ base


def deltas(s):
    """Each bone's move from its rest place, as a 4x4, for solved skeleton s."""
    out = {'Root': s['body'], 'Neck': s['neck'], 'Head': s['head']}
    base = s['body'][:3, :3]
    for k, leg in s['legs'].items():
        rest = REST['legs'][k]
        for bone, (a0, b0), (a, b) in ((f'Thigh{k}', (rest['hip'], rest['knee']), (leg['hip'], leg['knee'])),
                                       (f'Shin{k}', (rest['knee'], rest['ankle']), (leg['knee'], leg['ankle']))):
            r = aligned(np.asarray(b0) - a0, np.asarray(b) - a, base)
            out[bone] = motion.frame(r, np.asarray(a) - r @ a0)
        yaw = motion.rot('z', math.degrees(math.atan2(base[1, 0], base[0, 0])))
        out[f'Hoof{k}'] = motion.frame(yaw, leg['ankle'] - yaw @ rest['ankle'])
    return out


made = []
for name in motion.CLIPS:
    rows = []
    for p in motion.frames_of(name):
        d = deltas(motion.solve(p))
        rows.append({b.name: Matrix(d[b.name].tolist()) @ b.matrix_local for b in rig.data.bones})
    made.append((name, rows))
print('CLIPS', len(made), sum(len(r) for _, r in made), 'frames')

# Written as the cast's other figures are (tools/castkit.py), 1 tall: the game scales him by `tall`.
TALL = float(max(v.co.z for v in body.data.vertices))
rig.scale = (1 / TALL,) * 3
sys.path.insert(0, str(Path(__file__).resolve().parent))
import castkit  # noqa: E402

fig = castkit.Figure.__new__(castkit.Figure)
fig.rig, fig.body, fig.bones, fig.pose = rig, body, rig.data.bones, rig.pose.bones
fig.made, fig.table, fig.goals, fig.scaled = made, {}, {}, set()
blows = {name: {'hit': round(a, 4), 'done': round(b, 4)} for name, (a, b) in motion.BLOWS.items()}
fig.write(OUT, 'antler', {'tall': round(TALL, 3), 'blows': blows, 'gap': round(GAP, 3),
                          'pieces': {'roots': list(motion.ROOTS), 'stumps': [-1, -2, -3]}}, texture=2048, quality=84, quantize=True)
motion.write_js(str(Path(__file__).resolve().parent.parent / 'src/levels/isle/forest/antlerPath.js'), gap=round(GAP + .005, 2),
                source='tools/antler.py with tools/antler_motion.py')
