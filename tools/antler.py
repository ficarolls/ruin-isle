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
ANTLER_GROW, ANTLER_UP, ANTLER_OUT = 2.0, 42, 0      # the blades grown about their roots, splayed outward by degrees
TRIANGLES = 8550                # the scan's share of the 18 000 Old Antler may have (the driver, 2026-12-26)
ANTLER_TRIANGLES = 3400         # both palms (the driver: up to 3 500)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = motion.FPS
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
thin(antlers, ANTLER_TRIANGLES)


def used_mask(obj, size):
    """The texels the mesh's triangles cover (a texel and a half of margin round each)."""
    w, h = size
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
    return used


# --- the antlers repaired ----------------------------------------------------------------------------------------------
# Tripo's blades have what the concept has, a long sweeping shovel and fingers that taper and curve inward with grain
# along them, but they were torn where they grew out of his back. Each is cut once along a clean plane near its root
# (the burl on his brow covers the cut) and every open edge is closed by a domed cap of its own bark.
CUT_OUT = .7                     # metres out from the root, along the blade, where the inner edge is cut


def repair_antlers(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    uv = bm.loops.layers.uv.active
    for side, root in ROOTS_AT:
        mine = [v for v in bm.verts if v.co.y * side > 0]
        centre = sum((v.co for v in mine), Vector()) / len(mine)
        d = (centre - Vector(root))
        d.z *= .3                                         # the cut stands upright, across the blade's beam
        d.normalize()
        geom = list({e for v in mine for e in v.link_edges}) + list({f for v in mine for f in v.link_faces}) + mine
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=Vector(root) + d * CUT_OUT, plane_no=d, clear_inner=True)
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    old = set(bm.faces)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    caps = [f for f in bm.faces if f not in old]
    for f in caps:
        normal, centre = f.normal.copy(), f.calc_center_median()
        radius = max((v.co - centre).length for v in f.verts)
        hub = bmesh.ops.poke(bm, faces=[f])['verts'][0]
        hub.co = centre + normal * radius * .35           # a rolled, domed rim of bark, not a flat patch
    for f in (f for f in bm.faces if f not in old):
        for loop in f.loops:
            other = next((l for l in loop.vert.link_loops if l.face in old), None)
            if other:
                loop[uv].uv = other[uv].uv
            else:                                          # the dome's hub: the mean of its neighbours
                near = [l[uv].uv for e in loop.vert.link_edges for l in e.other_vert(loop.vert).link_loops if l.face in old]
                if near:
                    loop[uv].uv = sum(near, Vector((0, 0))) / len(near)
        f.smooth = True
    bm.to_mesh(obj.data)
    bm.free()
    print('ANTLERS repaired:', len(caps), 'open edges closed;', len(obj.data.polygons), 'faces')


repair_antlers(antlers)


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
    """How far outside the walkable rounded rectangle (u, w) lies: < 0 inside."""
    r = motion.BOARD['corner']
    qu, qw = np.abs(u) - (HU - r), np.abs(w) - (HW - r)
    return np.hypot(np.maximum(qu, 0), np.maximum(qw, 0)) + np.minimum(np.maximum(qu, qw), 0) - r


bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())


def skin_below(x, y, top):
    """The body's highest surface under (x, y), or None."""
    hit = bvh.ray_cast(Vector((x, y, top)), Vector((0, 0, -1)), 30)
    return hit[0].z if hit[0] else None


def walkable_radius(theta):
    """Distance from the board's centre to the edge of the walkable rounded rectangle, along angle theta."""
    d = np.array((math.cos(theta), math.sin(theta)))
    lo, hi = 0.0, 20.0
    for _ in range(40):
        mid = (lo + hi) / 2
        u, w = d * mid
        if outline(np.array(u), np.array(w)) <= 0:
            lo = mid
        else:
            hi = mid
    return lo


def wobble(theta, seed, terms):
    rng = np.random.default_rng(seed)
    return sum(a * math.sin(k * theta + rng.uniform(0, 2 * math.pi)) for k, a in terms)


def mat_reach(theta):
    """How far the mat reaches past the walkable edge: 1 to 2 m, most over the shoulders and hips."""
    u = math.cos(theta)
    over_bones = math.exp(-((abs(u) - .8) / .18) ** 2)
    return 1.15 + .55 * over_bones + .25 * wobble(theta, 3, ((3, .6), (5, .5), (9, .3)))


def cushion(theta, f):
    """Soft mounds of moss on the rim, outside the walkable board: the neck bank in front (up to 1.4 m over his
    shoulders, so one feels one stands ON somebody), cushions over the shoulders and hips, smaller ones between; they
    break the long straight line the flat board would draw."""
    u, w = math.cos(theta), math.sin(theta)
    bank = 1.4 * math.exp(-((theta + math.pi) % (2 * math.pi) - math.pi) ** 2 / .35) ** 1 if u > 0 else 0.0
    bones = .55 * math.exp(-((abs(u) - .82) / .12) ** 2)
    small = .22 * max(0.0, wobble(theta, 7, ((7, .7), (13, .5), (4, .4))))
    return (bank + bones + small) * math.sin(math.pi * min(1.0, f * 1.15)) ** .8


def tongue(theta):
    """How far a tongue of moss hangs down his flank below the mat's edge, 0 between tongues."""
    t = .5 + .5 * math.sin(theta * 11 + 1.7 + .6 * math.sin(theta * 3))
    u = math.cos(theta)
    over_bones = math.exp(-((abs(u) - .8) / .2) ** 2)
    return max(0.0, (t - .42) / .58) ** 1.3 * (1.8 + 2.0 * over_bones) * (.7 + .3 * math.sin(theta * 5 + 2))


def make_turf():
    """The glade on his back: a polar mesh round the board's centre. Inside the walkable rounded rectangle it is the
    board's gentle hump; past it the moss sinks over a rim 1-2 m wide, follows his body down, and hangs over his
    flanks in tongues, longest over the shoulders and hips; its free edge turns under. No straight edge anywhere."""
    sectors = 84
    inner = (0, .22, .42, .6, .74, .85, .93, 1.0)
    rim_steps, tongue_steps = 3, 4
    step = .7
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    rows = []
    for s in range(sectors):
        theta = 2 * math.pi * s / sectors
        n = np.array((math.cos(theta), math.sin(theta)))
        r = walkable_radius(theta)
        col = []
        for f in inner:
            u, w = n * r * f
            col.append(np.array((CX + u, w, CZ + hump(np.array(u), np.array(w)).item())))
        # The rim: outward from the walkable edge, sinking, never through his body.
        reach = mat_reach(theta)
        prev = col[-1]
        for j in range(1, rim_steps + 1):
            t = reach * j / rim_steps
            u, w = n * (r + t)
            fall = .9 * (t / reach) ** 1.6
            z = CZ + hump(np.array(u), np.array(w)).item() - fall + cushion(theta, t / reach)
            skin = skin_below(CX + u, w, CZ + 6)
            if skin is not None:
                z = max(z, skin + .1)
                p = np.array((CX + u, w, z))
            else:                                       # past the top of his flank: onto its side
                p = onto_flank(prev, n, step)
            col.append(p)
            prev = p
        # The tongue: down his flank.
        length = tongue(theta)
        for k in range(1, tongue_steps + 1):
            p = onto_flank(prev, n, length / tongue_steps) if length > .05 else prev.copy()
            col.append(p)
            prev = p
        rows.append(col)
    verts = [[bm.verts.new(tuple(p)) for p in col] for col in rows]
    for s in range(sectors):
        a, b = verts[s], verts[(s + 1) % sectors]
        for i in range(len(a) - 1):
            quad = (a[i], b[i], b[i + 1], a[i + 1])
            if len({v.co.to_tuple(4) for v in quad}) < 3:
                continue
            bm.faces.new(quad)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.01)
    # The free edge turns under: a lip of moss .3 m deep toward his body.
    edges = [e for e in bm.edges if e.is_boundary]
    new = bmesh.ops.extrude_edge_only(bm, edges=edges)['geom']
    for v in (g for g in new if isinstance(g, bmesh.types.BMVert)):
        d = Vector((CX, 0, CZ - 2)) - v.co
        d.z *= .3
        v.co += d.normalized() * .3
    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            p = loop.vert.co
            down = max(0.0, CZ - p.z)
            loop[uv].uv = (p.x / 4.0, (p.y + math.copysign(down, p.y)) / 4.0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new('Turf')
    bm.to_mesh(me)
    bm.free()
    turf = bpy.data.objects.new('Turf', me)
    scene.collection.objects.link(turf)
    print('TURF', len(me.polygons), 'triangles')
    return turf


def onto_flank(prev, n, step):
    """The next point of moss down his flank: a step out and down from prev, snapped onto his surface from outside."""
    guess = prev + np.array((n[0] * step * .35, n[1] * step * .35, -step))
    origin = Vector((guess[0] + n[0] * 4, guess[1] + n[1] * 4, guess[2]))
    hit = bvh.ray_cast(origin, Vector((-n[0], -n[1], 0)), 8)
    if hit[0]:
        return np.array(hit[0]) + np.array((n[0], n[1], 0)) * .1 + np.array(hit[1]) * .02
    return guess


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
MOSS = np.array([(.30, .38, .16), (.45, .52, .24), (.60, .64, .33)])     # dark, middle, light: a warm, dull meadow green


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


def texture_of(obj):
    return next(n for n in obj.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE').image


def dress_texture():
    """One pass over the shared texture: (1) texels no triangle uses take their neighbours' colour, so a thinned mesh
    never samples Tripo's empty background (white cracks); (2) the scan's dark olive moss takes the turf's warm green,
    its pattern calmed; (3) on the antlers, moss gives way to their own wood: their grain stays, no green streaks."""
    image = texture_of(body)
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = px[..., :3]
    on_body, on_antlers = used_mask(body, (w, h)), used_mask(antlers, (w, h))
    have = on_body | on_antlers
    for _ in range(12):
        acc, cnt = np.zeros_like(rgb), np.zeros((h, w), np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            acc += np.roll(rgb * have[..., None], (dy, dx), (0, 1))
            cnt += np.roll(have, (dy, dx), (0, 1))
        fill = ~have & (cnt > 0)
        rgb[fill] = acc[fill] / cnt[fill][:, None]
        have |= fill
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-4)
    hue = np.where(mx == rgb[..., 0], ((rgb[..., 1] - rgb[..., 2]) / np.maximum(mx - mn, 1e-4)) % 6, 9) * 60
    leaf_mask, leaf_val = (hue >= 15) & (hue <= 60) & (sat > .66) & (mx > .72), mx.copy()
    top, low = rgb.max(-1), rgb.min(-1)
    green = (rgb[..., 1] > rgb[..., 0] * 1.02) & (rgb[..., 1] > rgb[..., 2] * 1.2) & (top - low > .08)
    k = green.astype(np.float32)
    for _ in range(3):                                  # soft edges: the bark meets the moss without a fringe
        k = (k + np.roll(k, 1, 0) + np.roll(k, -1, 0) + np.roll(k, 1, 1) + np.roll(k, -1, 1)) / 5
    luma = rgb @ np.array([.3, .59, .11], dtype=np.float32)
    lo, hi = np.percentile(luma[green], 5), np.percentile(luma[green], 95)
    t = np.clip((luma - lo) / max(hi - lo, 1e-3), 0, 1)
    wood = rgb[on_antlers & ~green].mean(0)
    antler = (on_antlers & ~on_body).astype(np.float32)[..., None]
    moss = ramp(t * .75 + .2, MOSS).astype(np.float32)
    grain = (wood * (.8 + .4 * t)[..., None]).astype(np.float32)
    rgb[:] = rgb * (1 - k[..., None]) + (moss * (1 - antler) + grain * antler) * k[..., None]
    # Orange belongs to the King: the scan's pumpkin leaves (hue 28-60 degrees, strongly saturated; his wood lies at
    # 20-25) turn moss green on the antlers and pale cream elsewhere (its mushrooms). Measured on the raw texture.
    rgb[:] = np.where(leaf_mask[..., None] & on_antlers[..., None], np.array(MOSS[1], dtype=np.float32) * (leaf_val[..., None] / .6), rgb)
    rgb[:] = np.where(leaf_mask[..., None] & ~on_antlers[..., None], np.array((.80, .70, .52), dtype=np.float32) * np.clip(leaf_val[..., None] / .6, .6, 1.2), rgb)
    # The vine leaves on the antlers sample the atlas's outer rows (Tripo put their little islands there, where the
    # bleed fills them with wood): those rows become moss green.
    rows = np.zeros((h, w), bool)
    rows[:int(h * .028)], rows[-int(h * .028):] = True, True
    rgb[rows] = (np.array(MOSS[1], dtype=np.float32) * (leaf_val[rows][:, None] / .62)).clip(0, 1)
    k = k * ~leaf_mask * ~rows
    print('LEAVES', int(leaf_mask.sum()), 'texels,', int((leaf_mask & on_antlers).sum()), 'on the antlers')
    # His bark a little calmer than Tripo's: in the game's light its orange shouted over the meadow.
    luma = (rgb @ np.array([.3, .59, .11], dtype=np.float32))[..., None]
    bark = (1 - k)[..., None]
    old_oak = np.array((.94, 1.0, 1.05), dtype=np.float32)     # one step darker, less red: old oak, not salmon
    rgb[:] = rgb * (1 - bark) + (luma + (rgb - luma) * .55) * .8 * old_oak * bark
    image.pixels[:] = px.ravel()
    image.update()
    print('TEXTURE dressed: used', round(float((on_body | on_antlers).mean()), 3), 'moss', round(float(green.mean()), 3))


dress_texture()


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
SICK = (.20, .11, .21)           # the sickness: dark plum thorn wood
SICK_GLOW = (.42, .22, .62)
FRESH = (.86, .74, .52)          # fresh wood inside a stump
ROOT_DARK = (.16, .10, .12)      # the sick roots: dark wood
THORN = (.62, .56, .50)          # their hooked thorns
FERN = (.36, .58, .18)
MOSS_PROP = (.42, .62, .17)
CAP = (.80, .70, .52)            # the mushrooms: pale cream (orange belongs to the King)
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
    lean = rng.normal(0, .015, 2) + (np.array((-.06, -.11)) if (u < 0 and w < 0) else 0)   # one leans, old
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
    # Moss climbing its foot.
    props.solid([ring(at(.0), .92, 8, twist=.2), ring(at(.32), .7, 8, twist=.5), ring(at(.55), .52, 8, twist=.1)],
                [MOSS_PROP, MOSS_PROP], cap_low=False, cap_top=False)
    face = at(1.35) + (.56, 0, 0)
    for a in range(10):
        a0, a1 = 2 * math.pi * a / 10, 2 * math.pi * (a + 1) / 10
        p = [face + (.015, .2 * math.cos(t), .2 * math.sin(t)) for t in (a0, a1)]
        q = [face + (.015, .12 * math.cos(t), .12 * math.sin(t)) for t in (a1, a0)]
        props.face([p[0], p[1], q[0], q[1]], GOLD)


def fire_bowl(props, rng):
    """The forest's own fire bowl in the middle of the glade, of the meadow bowl's family (src/view/stages/isle/meadow/
    full/crag.js makeBowl: the same profile, .55 its size): a broad stone bowl on an eight-sided step, its inside burnt
    black with ash, cold until he rests; the forest lights it."""
    c = ground_at(*motion.BOWL[:2]) - (0, 0, .12)
    k = .55
    profile = [(0, 0), (1.25, 0), (1.4, .35), (1.1, .6), (1.25, .75), (2.1, 1.25), (2.25, 1.5), (2.0, 1.55), (1.6, 1.25), (0, 1.15)]
    rings = [ring(c + (0, 0, .25 + y * k), max(r * k, .01), 12) for r, y in profile]
    cols = [STONE_DARK, STONE_DARK, STONE, STONE, STONE, STONE, STONE, (.14, .12, .11), (.30, .28, .27)]
    props.solid(rings, cols, cap_low=False, cap_top=False)
    step = [ring(c + (0, 0, z), r, 8, twist=math.pi / 8) for z, r in ((-.2, 1.75), (.25, 1.6))]
    props.solid(step, [STONE_DARK], top_colour=STONE_DARK)


def burl(props, centre, radius, rng):
    """A knot of wood where an antler grows out of his brow: it closes the blade's open foot."""
    rings = []
    for k, (z, r) in enumerate(((-.6, .7), (-.2, 1.0), (.25, .95), (.6, .55))):
        rings.append(ring(np.asarray(centre) + (0, 0, z * radius), r * radius * (1 + .08 * rng.standard_normal()), 7, twist=k * .6))
    props.solid(rings, [BARK, (.44, .28, .17), (.48, .31, .19)], top_colour=(.48, .31, .19))


def bezier(p, t):
    a, b, c, d = (np.asarray(q, float) for q in p)
    return (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d


def root_spine(props, k, u, w, rng):
    """A tangle of the sickness gripping a wound in his back: six to eight dark roots of different thickness; some
    crawl one or two metres out over the moss and dive into it, all wind up and inward to 1.6-1.8 m, a few hooked
    thorns. The violet is only a glow deep inside (`_sick` on a small core and on the roots' inner ends). The pale ash
    round the wound is a stain in the turf (`_ash`, stain_turf below), not a disc. Every tangle differs.
    Each root of it is closed; those over the wound stand on the closed stump's flat top: when the tangle burns and
    breaks away, the stump shows fresh pale wood inside a violet rim."""
    centre = ground_at(u, w)
    top = centre + (0, 0, .03)                         # the stump's flat top, level with the moss: the tangle breaks off there
    strands = int(rng.integers(6, 9))
    tall = rng.uniform(1.6, 1.8)
    spin = rng.choice([-1, 1])
    a0 = rng.uniform(0, 2 * math.pi)
    for i in range(strands):
        a = a0 + 2 * math.pi * i / strands + rng.normal(0, .3)
        out = np.array((math.cos(a), math.sin(a), 0))
        side = np.array((-out[1], out[0], 0)) * spin
        thick = rng.uniform(.07, .2)
        crawl = i % 3 == 0                               # every third one crawls out over the moss first
        if crawl:
            far = rng.uniform(1.2, 2.0)
            g = ground_at(u + out[0] * far, w + out[1] * far)
            path = (g - (0, 0, .35), g + (0, 0, .12) - out * .6, top + out * .5 + (0, 0, .25), top + out * .35 + (0, 0, .4))
        else:
            r0 = rng.uniform(.15, .55)
            path = (top + out * r0, top + out * (r0 + .35) + (0, 0, .5 * tall),
                    top + side * .45 + out * .1 + (0, 0, .85 * tall), top + side * .1 - out * .15 + (0, 0, tall * rng.uniform(.85, 1.0)))
        rings, sick = [], []
        for j in range(8):
            t = j / 7
            c = bezier(path, t)
            ahead = bezier(path, min(1, t + .05)) - bezier(path, max(0, t - .05))
            r = thick * (1 - .75 * t) + .02
            rings.append(ring(c, r, 5, twist=t * 2 + i, z_axis=ahead))
            sick.append(.25 * (1 - t) if not crawl else 0.0)
        if not crawl:
            rings[0] = [tuple(np.array(q) * (1, 1, 0) + (0, 0, top[2])) for q in rings[0]]   # flat on the cut
        props.solid(rings, [ROOT_DARK], piece=k, sick=sick)
        if rng.random() < .4:                            # a hooked thorn
            t = rng.uniform(.35, .6)
            at = bezier(path, t)
            d = np.array((math.cos(a), math.sin(a), .5))
            d /= np.linalg.norm(d)
            mid = at + d * .25
            tip = mid + d * .2 - np.array((0, 0, .18))   # it hooks down at its end
            foot = ring(at, thick * .7, 3, z_axis=d)
            knee = ring(mid, thick * .35, 3, z_axis=d)
            props.solid([foot, knee], [ROOT_DARK], piece=k, cap_top=False)
            for q in range(3):
                props.face((knee[q], knee[(q + 1) % 3], tuple(tip)), THORN, piece=k)
    # The glow deep inside: a small closed core low in the tangle.
    core = [ring(top + (0, 0, z), r, 5) for z, r in ((.02, .06), (.25, .11), (.5, .07), (.65, .02))]
    props.solid(core, [SICK_GLOW], piece=k, sick=[1, 1, 1, 1])
    # The tangle's foot over the whole cut, gone with it.
    props.solid([ring(top, .58, 8, twist=k), ring(top + (0, 0, .04), .5, 8, twist=k)], [ROOT_DARK], piece=k, sick=[.2, .2])
    # The stump: closed, its top the cut: a violet rim round fresh pale wood.
    low = [ring(top - (0, 0, z), .6 + .05 * (z > 0), 8, twist=k) for z in (.7, 0)]
    props.solid(low, [BARK], piece=-k, cap_top=False)
    rim = ring(top, .6, 8, twist=k)
    inner = ring(top + (0, 0, .01), .46, 8, twist=k)
    for q in range(8):
        props.face((rim[q], rim[(q + 1) % 8], inner[(q + 1) % 8], inner[q]), ROOT_DARK, piece=-k)
    props.face(inner, FRESH, piece=-k)


def stain_turf(turf):
    """The pale ash round each wound, as a soft stain in the turf: `_ash` 1 near the tangle, fading out unevenly by
    2-2.6 m; the game mixes the turf toward ash there while he is sick."""
    co = coords(turf)
    ash = np.zeros(len(co))
    rng = np.random.default_rng(31)
    for u, w, _ in motion.ROOTS.values():
        c = ground_at(u, w)
        d = np.hypot(co[:, 0] - c[0], co[:, 1] - c[1])
        a = np.arctan2(co[:, 1] - c[1], co[:, 0] - c[0])
        reach = 2.0 + .35 * np.sin(a * 3 + rng.uniform(0, 6)) + .25 * np.sin(a * 5 + rng.uniform(0, 6))
        ash = np.maximum(ash, smooth((reach - d) / 1.1) * (co[:, 2] > CZ - 1))
    layer = turf.data.attributes.new('_ash', 'FLOAT', 'POINT')
    layer.data.foreach_set('value', ash.astype(np.float32))
    print('ASH stain on', int((ash > .05).sum()), 'turf points')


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
        burl(props, root + np.array((-.15, side * .45, .25)), 1.5, rng)   # covers the cut and the stretched seam
    for k, (name, (u, w, _)) in enumerate(motion.ROOTS.items(), 1):
        root_spine(props, k, u, w, rng)
    dress_edges(props, rng)
    obj = props.mesh('Props')
    obj.data.materials.append(material('Props'))
    for p in obj.data.polygons:
        p.use_smooth = False
    return obj


props = make_props()
stain_turf(turf)


EYE_Z = 6.7                     # the carved lid, under the brow's shadow, wide of the nose
EYE_Y = 2.5


def make_eyes():
    """His eyes, open when he stands: two almond lights set into the sockets under his brow (found by rays from the
    front), on a bone of their own (`Eyes`) that shuts them to nothing asleep. `_sick` 1: they glow violet while he
    is sick; `_eyes` 1: the game turns them gold when he wakes healed."""
    tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    bm = bmesh.new()
    col = bm.loops.layers.color.new('Col')
    sick, eyes, piece = (bm.verts.layers.float.new(n) for n in ('_sick', '_eyes', '_piece'))
    centres = []
    for side in (1, -1):
        hits = [(z, tree.ray_cast(Vector((30, side * EYE_Y, z)), Vector((-1, 0, 0)), 40)) for z in np.arange(6.0, 10.4, .08)]
        hits = [(z, h) for z, h in hits if h[0]]
        # The carved closed lid is the bulge just under the brow's shadow, about 7 m up (the face's middle): the eye is
        # set onto it, covering it.
        best = min((h for z, h in hits if abs(z - EYE_Z) < .05), key=lambda h: abs(h[0].z - EYE_Z))
        p, n = best[0], best[1]
        out = Vector((n.x, n.y, 0)).normalized()
        across = Vector((0, 0, 1)).cross(out).normalized()
        up = out.cross(across).normalized()
        c = p + out * .04
        centres.append(c)

        def almond(width, height, bulge, depth, colour, glow):
            """A closed almond lens on the face: domed out by bulge, a back face depth into him; its outer corner a
            little higher (an angry slant)."""
            ring = [bm.verts.new(c + across * math.cos(a) * width / 2 + up * (math.sin(a) * height / 2 - .08 * math.cos(a) * side))
                    for a in (2 * math.pi * q / 12 for q in range(12))]
            hub, back = bm.verts.new(c + out * bulge + up * .02), bm.verts.new(c - out * depth)
            made = []
            for q in range(12):
                made += [bm.faces.new((ring[q], ring[(q + 1) % 12], hub)), bm.faces.new((ring[(q + 1) % 12], ring[q], back))]
            for f in made:
                for loop in f.loops:
                    loop[col] = (*colour, 1)
            for v in ring + [hub, back]:
                v[sick], v[eyes] = glow, glow
        # A dark rim over the carved lid, then the eye itself: .9 m wide, domed, its iris lit.
        almond(1.45, .75, .06, .3, (.05, .03, .04), 0.0)
        almond(1.1, .5, .18, .24, (.36, .16, .52), 1.0)
    for v in bm.verts:
        v[piece] = 0.0
    me = bpy.data.meshes.new('Eyes')
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new('Eyes', me)
    scene.collection.objects.link(obj)
    obj.data.materials.append(props.data.materials[0])
    print('EYES at', [tuple(round(x, 2) for x in c) for c in centres])
    return obj, (centres[0] + centres[1]) / 2


eyes, EYES_AT = make_eyes()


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
         ('Head', tuple(motion.HEAD), tuple(motion.MUZZLE), 'Neck'),
         ('AntlerL', tuple(motion.ANTLERS['L']['root']), tuple(motion.ANTLERS['L']['tip']), 'Head'),
         ('AntlerR', tuple(motion.ANTLERS['R']['root']), tuple(motion.ANTLERS['R']['tip']), 'Head'),
         ('Eyes', tuple(EYES_AT), tuple(EYES_AT + Vector((.6, 0, 0))), 'Head')]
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
ac = coords(antlers)
skin(antlers, {'AntlerL': (ac[:, 1] > 0).astype(float), 'AntlerR': (ac[:, 1] <= 0).astype(float)})
one_bone(turf, 'Root')
pc = coords(props)
front = pc[:, 0] > motion.BOARD['centre'][0] + motion.BOARD['half'][0] + 1.0
skin(props, {'Root': (~front).astype(float), 'AntlerL': (front & (pc[:, 1] > 0)).astype(float),
             'AntlerR': (front & (pc[:, 1] <= 0)).astype(float)})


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

one_bone(eyes, 'Eyes')
for o in (antlers, turf, props, eyes):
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
    out = {'Root': s['body'], 'Neck': s['neck'], 'Head': s['head'], 'AntlerL': s['antlers']['L'], 'AntlerR': s['antlers']['R']}
    # His eyes open as his antlers rise: shut to nothing asleep, open standing.
    k = max(.02, 1 - s['fall'])
    c = np.asarray(EYES_AT)
    out['Eyes'] = s['head'] @ motion.frame(np.eye(3) * k, c - c * k)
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
fig.made, fig.table, fig.goals, fig.scaled = made, {}, {}, {'Eyes'}
blows = {name: {'hit': round(a, 4), 'done': round(b, 4), 'end': round(min(1.0, b + .25), 4)} for name, (a, b) in motion.BLOWS.items()}
fig.write(OUT, 'antler', {'tall': round(TALL, 3), 'blows': blows, 'gap': round(GAP, 3),
                          'pieces': {'roots': list(motion.ROOTS), 'stumps': [-1, -2, -3]}}, texture=2048, quality=76, quantize=True,
          tolerance='0.00002')   # his board is 16 m long: a turn of a tenth of a degree moves its end 3 cm
# Packed with meshopt (the game's loader decodes it, as for the cloak): a guardian's 24 clips and 18 000 triangles fit
# in half the bytes.
import subprocess  # noqa: E402
subprocess.run(f'npx --yes @gltf-transform/cli@4 meshopt --level high "{OUT}" "{OUT}"', shell=True, check=True)
motion.write_js(str(Path(__file__).resolve().parent.parent / 'src/levels/isle/forest/antlerPath.js'), gap=round(GAP + .005, 2),
                source='tools/antler.py with tools/antler_motion.py')
