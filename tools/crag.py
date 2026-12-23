"""Builds public/crag.glb: the Fire Crag west of the meadow's court, grown in Blender round the way of its rules.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/crag.py -- public/crag.glb

The way comes from src/levels/isle/meadow/crag.js (read through node): its masses (outline and top), its ramps
(polylines with a half width), the terrace, the cleft, the grotto. The rock is grown round it so that what one sees is
what one stands on: each mass a convex hull of a few rings of its outline (broad facets, a soft bevel), each ramp a
ledge of rock whose top is the ramp itself, the room above every ledge cut out of the rock (the old hands' work), the
natural bridge an arch of rock, the tongue a mass that juts out over the sea with air under it.

The file: `Crag` (the rock, one material `Rock`, at most 45 000 triangles), `CragPlain` (the same at 1 500 for the plain
picture), `Terrace`, `Bowl`, `Arch` and `Gate` as their own pieces (material `Stone`), and three plant shapes `Pine`,
`Shrub` and `Bent` (material `Leaves` and `Bark`) that the scene's extras `crag.plants` place as instances. The
extras also carry `crag.shelves`: outlines [[x, z], ...] at a height where grass grows.
Coordinates: the game's (x east, y up, z south), metres; glTF's y up is the game's y.
"""
import json
import math
import os
import random
import subprocess
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else str(ROOT / 'public' / 'crag.glb')
LOOK = 'CRAG_LOOK' in os.environ                          # stop before writing: a look script goes on from here

WAY = json.loads(subprocess.run(
    ['node', '--input-type=module', '-e',
     "const m = await import('./src/levels/isle/meadow/crag.js');"
     "console.log(JSON.stringify({ stacks: m.STACKS, ramps: m.RAMPS, bowl: m.BOWL, cleft: m.CLEFT, fall: m.FALL,"
     " pool: m.POOL, grotto: m.GROTTO, gap: m.GAP, arch: m.ARCH, narrow: m.NARROW, high: m.HIGH }));"],
    cwd=ROOT, check=True, capture_output=True, text=True).stdout)
STACK = {s['name']: s for s in WAY['stacks']}
BOTTOM = -8.0                                              # the rock's foot, under the sea floor


def game(x, y, z):
    """The game's point (x east, y up, z south) in Blender's axes (x east, y north, z up)."""
    return Vector((x, -z, y))


# ---------------------------------------------------------------- building blocks
def new_object(name, bm):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def hull(name, points):
    bm = bmesh.new()
    for p in points:
        bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=bm.verts, use_existing_faces=False)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_object(name, bm)


def loft(name, sections, cap=True):
    """A solid from cross-sections, each a list of the same number of points, in order round the section."""
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in s] for s in sections]
    n = len(sections[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_object(name, bm)


def apply(obj, kind, **settings):
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new(kind, kind)
    for k, v in settings.items():
        setattr(mod, k, v)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def boolean(obj, other, operation):
    before = triangles(obj)
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new('Cut', 'BOOLEAN')
    mod.operation, mod.object, mod.solver = operation, other, 'MANIFOLD'
    bpy.ops.object.modifier_apply(modifier=mod.name)
    print('BOOL', operation, other.name, before, '+', triangles(other), '->', triangles(obj))


def soft(obj, width=.45, segments=2, angle=30):
    """Big calm facets with soft edges: a bevel on every edge sharper than `angle`."""
    apply(obj, 'BEVEL', width=width, segments=segments, limit_method='ANGLE', angle_limit=math.radians(angle),
          harden_normals=False)


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


rng = random.Random(46)


# ---------------------------------------------------------------- the masses
def middle():
    xs = [s['x'] for s in WAY['stacks']]
    zs = [s['z'] for s in WAY['stacks']]
    return sum(xs) / len(xs), sum(zs) / len(zs)


def reach(s, y):
    """How far the rock of a mass reaches from its middle at height y (as crag.js has it)."""
    return s['r'] + (s['foot'] - s['r']) * min(1, max(0, 1 - y / s['top']))


MEADOW = (-10, -14)                                        # the court: where the masses' feet step back to
LEAN = .22                                                 # how far a foot steps back, per metre of the mass's height


def mass(s):
    """A mass of old sea rock: its outline in rings from the foot to the top, flaring down to its foot, leaning out
    from the crag's middle, every corner pushed on its own so the faces break into a few broad facets; flat on top at
    the rules' height and a little wider than the rules' outline, so the top one stands on is the top one sees."""
    # The masses lean out to the sea: their feet step back toward the meadow, their tops stand where the rules have
    # them, so the faces to the sea overhang a little and those to the meadow slope.
    back = math.atan2(MEADOW[1] - s['z'], MEADOW[0] - s['x'])
    levels = [BOTTOM, s['top'] * .55, s['top']]
    points = []
    for k, y in enumerate(levels):
        last = k == len(levels) - 1
        widen = 1.04 if last else reach(s, y) / s['r']
        corners = s['corners'] if k else s['corners'][::2]          # the foot: fewer, broader faces
        for i, (cx, cz) in enumerate(corners):
            j = 1 if last else 1 + (rng.random() - .5) * .22
            twist = 0 if last else (rng.random() - .5) * .12
            dx, dz = (cx - s['x']) * widen * j, (cz - s['z']) * widen * j
            dx, dz = dx * math.cos(twist) - dz * math.sin(twist), dx * math.sin(twist) + dz * math.cos(twist)
            shift = LEAN * s['top'] * (1 - max(BOTTOM, y) / s['top']) ** 1.4
            points.append(game(s['x'] + dx + math.cos(back) * shift, y, s['z'] + dz + math.sin(back) * shift))
    POINTS[s['name']] = points
    obj = hull('Mass_' + s['name'], points)
    soft(obj, width=1.0, segments=2, angle=25)
    return obj


POINTS = {}


def block(name, x, z, y0, y1, w, d, yaw=0, tilt=0, toward=0, taper=.82, bevel=1.4, sides=6, slant=.18):
    """A great block of sea rock: an uneven prism of `sides` faces, w x d (along and across its yaw), from y0 to y1,
    narrower on top and its top slanting, tilted `tilt` degrees toward the compass angle `toward` (game degrees,
    0 east, 90 south), every edge worn round."""
    seed = random.Random(name)
    c, s_ = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    outline = []
    for i in range(sides):
        a = (i + (seed.random() - .5) * .45) / sides * math.tau
        k = 1 + (seed.random() - .5) * .3
        outline.append((math.cos(a) * w / 2 * k, math.sin(a) * d / 2 * k))
    lift = [(seed.random() - .5) * 2 * slant * (y1 - y0) * .25 for _ in outline]
    bm = bmesh.new()
    ring = lambda y, k, up: [bm.verts.new(game(x + (u * c - v * s_) * k, y + up[i], z + (u * s_ + v * c) * k))
                             for i, (u, v) in enumerate(outline)]
    low, high = ring(y0, 1, [0] * sides), ring(y1, taper, lift)
    bm.faces.new(low[::-1])
    bm.faces.new(high)
    for i in range(sides):
        bm.faces.new((low[i], low[(i + 1) % sides], high[(i + 1) % sides], high[i]))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_object(name, bm)
    if tilt:
        a = math.radians(toward)
        axis = Vector((math.cos(a), -math.sin(a), 0)).cross(Vector((0, 0, 1)))
        pivot = game(x, y0, z)
        obj.data.transform(Matrix.Translation(pivot) @ Matrix.Rotation(-math.radians(tilt), 4, axis) @ Matrix.Translation(-pivot))
    soft(obj, width=bevel, segments=3, angle=20)
    return obj


# The forms of out/crag-path.png: great leaning blocks, each a few broad faces. (x, z, foot, top, along, across,
# yaw, tilt, toward): the masses of the rules stand on them, their tops cut flat later at the rules' heights.
BLOCKS = [
    ('shoulder', -31, -16, BOTTOM, 13.5, 22, 18, 20, 6, 200),
    ('shoulder-boulder', -25, -8, BOTTOM, 6, 12, 9, -15, 12, 120),
    ('south', -49, -6, BOTTOM, 23.5, 28, 20, 28, 10, 160),
    ('west', -69, -21, BOTTOM, 36, 24, 22, 12, 9, 200),
    ('back', -62, -30, BOTTOM, 46, 16, 34, 58, 14, 210),
    ('peak', -58, -33, BOTTOM, 56, 26, 16, 35, 12, 230),
    ('peak-foot', -60, -46, BOTTOM, 20, 26, 14, -20, 10, 250),
    ('north', -44, -25, BOTTOM, 33.5, 18, 15, 18, 6, 300),
    ('north-foot', -37, -38, BOTTOM, 11, 16, 12, 40, 10, 290),
]


def ridge(a, b):
    """Two masses as one leaning slab: the hull of both, its back a slope from one top to the other."""
    obj = hull(f'Ridge_{a}_{b}', POINTS[a] + POINTS[b])
    soft(obj, width=.6)
    return obj


def top_room(s, high=6):
    """The air over a mass's top: no rock of a higher neighbour hangs over where one stands."""
    ring = [(s['x'] + (cx - s['x']) * 1.08, s['z'] + (cz - s['z']) * 1.08) for cx, cz in s['corners']]
    return hull('TopRoom_' + s['name'], [game(x, s['top'] + .01, z) for x, z in ring] + [game(x, s['top'] + high, z) for x, z in ring])


# ---------------------------------------------------------------- the ledges, their room, the bridge
def across(points, i):
    q, o = points[min(len(points) - 1, i + 1)], points[max(0, i - 1)]
    dx, dz = q[0] - o[0], q[1] - o[1]
    length = math.hypot(dx, dz) or 1
    return -dz / length, dx / length


def hugged(pts):
    """The mass a ramp winds round: the one it keeps the steadiest distance from."""
    def spread(s):
        d = [math.hypot(s['x'] - x, s['z'] - z) for x, z, _ in pts]
        mean = sum(d) / len(d)
        return sum((v - mean) ** 2 for v in d) / len(d) + mean * .02
    return min((s for s in WAY['stacks'] if s['name'] != 'terrace'), key=spread)


def ledge(name, ramp, depth=3.2, inward=1.6):
    """A ledge of rock whose top is the ramp: flat across, a rough lip outside, sinking into the rock inside."""
    pts, half = ramp['points'], ramp['half']
    near = hugged(pts)
    sections = []
    for i, (x, z, y) in enumerate(pts):
        nx, nz = across(pts, i)
        # Which side is the rock: the side of the mass the ramp hugs.
        if (near['x'] - x) * nx + (near['z'] - z) * nz < 0:
            nx, nz = -nx, -nz
        inner, outer = half + inward, half + .12
        sections.append([game(x + nx * inner, y, z + nz * inner), game(x - nx * outer, y, z - nz * outer),
                         game(x - nx * (outer - .5), y - depth, z - nz * (outer - .5)),
                         game(x + nx * (inner + 1.2), y - depth - 2.5, z + nz * (inner + 1.2))])
    obj = loft(name, sections)
    soft(obj, width=.18, segments=2, angle=40)
    return obj


def room(name, ramp, high=3.4):
    """The room above a ledge, cut out of the rock: a hero walks it with his head free."""
    pts, half = ramp['points'], ramp['half'] + .3
    near = hugged(pts)
    sections = []
    for i, (x, z, y) in enumerate(pts):
        nx, nz = across(pts, i)
        if (near['x'] - x) * nx + (near['z'] - z) * nz < 0:
            nx, nz = -nx, -nz
        # From the rock's side of the ledge out past its outer edge: open to the sea, a roof of rock on the inside.
        sections.append([game(x + nx * half, y + .01, z + nz * half), game(x - nx * (half + 4), y + .01, z - nz * (half + 4)),
                         game(x - nx * (half + 6), y + high + 3, z - nz * (half + 6)), game(x + nx * (half + .6), y + high, z + nz * (half + .6))])
    # A little longer at both ends, so no lip of rock stays where a ledge meets a top.
    return loft(name, sections)


def bridge(ramp):
    """The natural bridge: a rough arch of rock over the sea, its top the ramp, a low rim on both sides."""
    pts, half = ramp['points'], ramp['half']
    sections = []
    n = len(pts)
    dense = []
    for i in range(n - 1):
        for t in (0, .25, .5, .75):
            a, b = pts[i], pts[i + 1]
            dense.append([a[k] + (b[k] - a[k]) * t for k in range(3)])
    dense.append(pts[-1])
    for i, (x, z, y) in enumerate(dense):
        u = i / (len(dense) - 1)
        nx, nz = across(dense, i)
        thick = 1.5 + 9 * (2 * u - 1) ** 4                 # thin in the middle, the arch's feet deep in the rock
        w = half + .35
        sections.append([game(x + nx * w, y + .25, z + nz * w), game(x + nx * (w - .25), y, z + nz * (w - .25)),
                         game(x - nx * (w - .25), y, z - nz * (w - .25)), game(x - nx * w, y + .25, z - nz * w),
                         game(x - nx * (w + .4), y - thick, z - nz * (w + .4)), game(x + nx * (w + .4), y - thick, z + nz * (w + .4))])
    obj = loft('Bridge', sections)
    soft(obj, width=.15, segments=2, angle=40)
    return obj


def tongue():
    """The tongue: the rock under the terrace, jutting north over the sea from the peak, air under its far half."""
    t, peak = WAY['high'], STACK['peak']
    points = []
    for k in range(12):
        a = k / 12 * math.tau
        for y, r in ((t['top'] - .25, t['r'] * 1.08), (t['top'] - 3.5, t['r'] * .95)):
            points.append(game(t['x'] + math.cos(a) * r, y, t['z'] + math.sin(a) * r))
    # Where it grows out of the peak and the north mass: low and wide on their sides only.
    for dx, dz, y in ((-5.5, 2, 24), (-6, -1, 30), (-3, 4, 30), (1, 5.5, 34), (-6, 4.5, 20)):
        points.append(game(t['x'] + dx, y, t['z'] + dz))
    obj = hull('Tongue', points)
    soft(obj, width=.5)
    return obj


# ---------------------------------------------------------------- build
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
ramps = WAY['ramps']
masses = [mass(s) for s in WAY['stacks'] if s['name'] != 'terrace']
rock = masses[0]
for m in masses[1:]:
    boolean(rock, m, 'UNION')
    bpy.data.objects.remove(m)
# The saddle under the natural bridge: a deep notch out of the back between the south mass and the west one.
b3 = ramps[3]['points']
sx, sz, _ = b3[0]
ex, ez, _ = b3[-1]
ux, uz = ex - sx, ez - sz
L = math.hypot(ux, uz)
ux, uz = ux / L, uz / L
mx, mz = (sx + ex) / 2, (sz + ez) / 2
saddle = hull('Saddle', [game(mx + ux * d * L * .5 - uz * w, y, mz + uz * d * L * .5 + ux * w)
                         for d, y in ((-.55, 20.4), (.55, 20.4), (-.15, 6), (.15, 6), (-.7, 30), (.7, 30))
                         for w in (-13, 13)])
boolean(rock, saddle, 'DIFFERENCE')
bpy.data.objects.remove(saddle)
t = tongue()
boolean(rock, t, 'UNION')
bpy.data.objects.remove(t)
for s in WAY['stacks']:
    if s['name'] in ('peak', 'terrace'):
        continue
    cut = top_room(s)
    boolean(rock, cut, 'DIFFERENCE')
    bpy.data.objects.remove(cut)

# The cleft in the north mass's east face and the grotto at its foot.
c, g = WAY['cleft'], WAY['grotto']
cleft = hull('Cleft', [game(c['x'] + dx, y, c['z'] + dz) for dx in (-3.2, 7) for dz in (-c['r'], c['r']) for y in (g['y'] - .2, WAY['fall']['top'] + 2)]
             + [game(c['x'] - 4.5, WAY['fall']['top'] + 6, c['z'])])
boolean(rock, cleft, 'DIFFERENCE')
bpy.data.objects.remove(cleft)

# The ledges' room out of the rock, then the ledges and the bridge onto it.
for i, r in enumerate(ramps):
    if i == 3:
        continue
    cut = room(f'Room{i}', r)
    boolean(rock, cut, 'DIFFERENCE')
    bpy.data.objects.remove(cut)
for i, r in enumerate(ramps):
    piece = bridge(r) if i == 3 else ledge(f'Ledge{i}', r)
    boolean(rock, piece, 'UNION')
    bpy.data.objects.remove(piece)

rock.name = rock.data.name = 'Crag'
print('ROCK', triangles(rock), 'triangles')

if not LOOK:
    raise SystemExit  # pieces, plants, plain and export come next
