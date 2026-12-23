"""Builds public/crag.glb and src/levels/isle/meadow/crag-grid.json: the Fire Crag west of the meadow's court.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/crag.py

The rock first, as out/crag-path.png draws it: ten great slabs of old sea rock, all leaning the same way (their
crests rise to the right of the meadow's path and their tops shift right as they rise), joined, then worn soft. Then the
way of src/levels/isle/meadow/crag-way.js (read through node) is cut into it: the room above every ramp is cut out of
the rock, the rock under every ramp is filled up to it, so that along the way what one sees is what one stands on;
the crack across the ledge is cut, the saddle under the natural bridge, the cleft of the fall and its grotto.
Last the rock is sampled on a 1 m grid from above: crag.js reads the land off the way from there.

The file: `Crag` (the rock and the way, material `Rock`, at most 45 000 triangles), `CragPlain` (the same at 1 500 for
the plain picture), `Terrace`, `Bowl`, `Arch` and `Gate` as their own pieces (material `Stone`), three plant shapes
`Pine`, `Shrub` and `Bent` (materials `Leaves`, `Bark`) placed by the scene's extras `crag.plants`, and `crag.shelves`
(the grid cells where grass grows: flat enough, open to the sky, not the way).
Coordinates: the game's (x east, y up, z south), metres; glTF's y up is the game's y.
"""
import json
import math
import os
import random
import subprocess
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'crag.glb'
GRID_OUT = ROOT / 'src' / 'levels' / 'isle' / 'meadow' / 'crag-grid.json'
LOOK = 'CRAG_LOOK' in os.environ                          # stop before writing: a look script goes on from here

WAY = json.loads(subprocess.run(
    ['node', '--input-type=module', '-e',
     "const m = await import('./src/levels/isle/meadow/crag-way.js');"
     "console.log(JSON.stringify({ ramps: m.RAMPS, gap: m.GAP, terrace: m.TERRACE, bowl: m.BOWL, cleft: m.CLEFT,"
     " fall: m.FALL, pool: m.POOL, grotto: m.GROTTO, arch: m.ARCH, gate: m.GATE, rests: m.RESTS, crag: m.CRAG }));"],
    cwd=ROOT, check=True, capture_output=True, text=True).stdout)
RAMPS = WAY['ramps']
BOTTOM = -8.0                                              # the rock's foot, under the sea floor
rng = random.Random(46)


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


def loft(name, sections):
    """A closed solid from cross-sections, each a list of the same number of points in order round the section."""
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in s] for s in sections]
    n = len(sections[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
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
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new('Cut', 'BOOLEAN')
    mod.operation, mod.object, mod.solver = operation, other, 'MANIFOLD'
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(other)


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


# ---------------------------------------------------------------- the slabs
# Laid out as the meadow's path sees them: u to the right of its view, v away from it, before SU and SV.
SU, SV = .95, .62                                          # wide across the path's view, shallow along it
RIGHT, DEPTH = (.9, -.43), (-.43, -.9)
BOWL_AT = (9, 10)                                          # the tongue's middle, where the bowl stands
C = (WAY['bowl']['x'] - SU * BOWL_AT[0] * RIGHT[0] - SV * BOWL_AT[1] * DEPTH[0],
     WAY['bowl']['z'] - SU * BOWL_AT[0] * RIGHT[1] - SV * BOWL_AT[1] * DEPTH[1])


def world(u, v):
    return C[0] + SU * u * RIGHT[0] + SV * v * DEPTH[0], C[1] + SU * u * RIGHT[1] + SV * v * DEPTH[1]


# name, u0, u1, v, thickness, crest at u0, crest at u1, foot, crest width (share), lean (u per metre up),
# then optionally the foot's height at u0 and u1 (a slab that hangs) and a cap (metres cut, slope in degrees).
SLABS = [
    ('back1', -34, -28, 13, 20, 20, 26, 5, .7, .18),
    ('back2', -30, -22, 14, 21, 31, 37, 6, .75, .18, BOTTOM, BOTTOM, (3, 8)),
    ('back3', -24, -12, 15, 22, 42, 60, 9, .8, .2, BOTTOM, BOTTOM, (6, 10)),
    ('tongue', 1, 17, 8.5, 14, 46, 46, 1.5, .95, 0, 31, 40),
    ('middle', -24, -6, -10, 18, 18, 27, 8, .75, .22, BOTTOM, BOTTOM, (3, 8)),
    ('shoulder', 2, 32, -12, 18, 13, 2.5, 7, .8, .08),
    ('cleft', 6, 16, 0, 12, 26, 37, 5, .8, .18, BOTTOM, BOTTOM, (5, 10)),
    ('westfoot', -32, -22, 2, 16, 10, 15, 5, .7, .3),
    ('northfoot', -4, 20, 20, 14, 8, 16, 5, .7, .15),
    ('neck', -12, 4, 15, 14, 42, 45, 3, .8, .05, 20, 30),
]


def slab(name, u0, u1, v, thick, yl, yr, foot=6, ridge=.35, lean=.25, bl=BOTTOM, br=BOTTOM, cap=None):
    """A long chunky slab across the path's view from u0 to u1, its crest from yl (left) to yr (right), leaning
    right: three sections, each a loaf with a wide foot, shoulders at three quarters of its height, a broad crest."""
    pts = []
    for t in (0, .5, 1):
        u, y, b = u0 + (u1 - u0) * t, yl + (yr - yl) * t, bl + (br - bl) * t
        end = -1 if t == 0 else 1 if t == 1 else 0
        for h, half, du in ((b, thick / 2 + foot, end * foot), (b + (y - b) * .72, thick / 2, end * foot * .4), (y, thick * ridge / 2, 0)):
            for side in (-1, 1):
                x, z = world(u + du + lean * max(h, 0), v + side * half)
                pts.append(game(x, h, z))
    obj = hull('Slab_' + name, pts)
    if cap:
        # Old sea rock has shoulders, not points: the crest cut off `drop` metres down a plane that slants with the
        # strata, rising to the right.
        drop, slope = cap
        ur, k, cut = u1 + lean * yr, math.tan(math.radians(slope)), []
        for du in (-80, 80):
            for dv in (-40, 40):
                x, z = world(ur + du, v + dv)
                cut += [game(x, yr - drop + du * k, z), game(x, yr - drop + du * k + 200, z)]
        boolean(obj, hull(name + '_cap', cut), 'DIFFERENCE')
    return obj


# ---------------------------------------------------------------- the way
def across(points, i):
    q, o = points[min(len(points) - 1, i + 1)], points[max(0, i - 1)]
    dx, dz = q[0] - o[0], q[1] - o[1]
    length = math.hypot(dx, dz) or 1
    return -dz / length, dx / length


def dense(points, step=1.0, beyond=1.2):
    """The ramp's points every `step` metres, and `beyond` metres more at both ends at the end's height, so where two
    ramps meet no lip of rock stays between their cuts."""
    def past(a, b):
        dx, dz = a[0] - b[0], a[1] - b[1]
        length = math.hypot(dx, dz) or 1
        return [a[0] + dx / length * beyond, a[1] + dz / length * beyond, a[2]]
    def joined(p):
        # An end where another ramp goes on needs no more rock: that ramp's own rock is there.
        return sum(1 for r in RAMPS for q in (r['points'][0], r['points'][-1]) if math.hypot(q[0] - p[0], q[1] - p[1]) < .5) > 1
    head = [] if joined(points[0]) and beyond < 1 else [past(points[0], points[1])]
    tail = [] if joined(points[-1]) and beyond < 1 else [past(points[-1], points[-2])]
    points = head + points + tail
    out = []
    for a, b in zip(points, points[1:]):
        n = max(1, math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / step))
        out += [[a[k] + (b[k] - a[k]) * i / n for k in range(3)] for i in range(n)]
    return out + [points[-1]]


def ground(obj, x, z, above):
    """Where the rock is under (x, z), looking down from `above`."""
    inv = obj.matrix_world.inverted()
    hit, loc, *_ = obj.ray_cast(inv @ game(x, above, z), Vector((0, 0, -1)))
    return loc.z if hit else BOTTOM


def room(ramp, i, high=3.6):
    """The room above a ramp, cut out of the rock: wider as it rises, so the cut faces lean back like old work."""
    pts, half = dense(ramp['points']), ramp['half'] + .25
    sections = []
    for j, (x, z, y) in enumerate(pts):
        nx, nz = across(pts, j)
        sections.append([game(x + nx * half, y + .02, z + nz * half), game(x - nx * half, y + .02, z - nz * half),
                         game(x - nx * (half + 1.2), y + high + 2, z - nz * (half + 1.2)),
                         game(x + nx * (half + 1.2), y + high + 2, z + nz * (half + 1.2))])
    return loft(f'Room{i}', sections)


def fill(ramp, i, rock):
    """The rock under a ramp, up to it: a ledge on the face, a causeway on the shoulder, a buttress over a gap."""
    pts, half = dense(ramp['points'], beyond=ramp['half'] * .9), ramp['half'] + .15
    sections = []
    for j, (x, z, y) in enumerate(pts):
        nx, nz = across(pts, j)
        low = min(y - 2.5, min(ground(rock, x + nx * s * half, z + nz * s * half, y - .3) for s in (-1, 0, 1)) - 1.5)
        sections.append([game(x + nx * half, y, z + nz * half), game(x - nx * half, y, z - nz * half),
                         game(x - nx * (half + .9), low, z - nz * (half + .9)), game(x + nx * (half + .9), low, z + nz * (half + .9))])
    return loft(f'Fill{i}', sections)


def crack():
    """The crack across the ledge up the middle mass: 2.2 m across, down to the sea."""
    g = WAY['gap']
    a, b = RAMPS[2]['points'][1], RAMPS[2]['points'][2]
    ux, uz = b[0] - a[0], b[1] - a[1]
    length = math.hypot(ux, uz)
    ux, uz = ux / length, uz / length
    pts = []
    for su in (-1, 1):
        for sv in (-1, 1):
            x = g['x'] + ux * su * g['along'] / 2 - uz * sv * g['across'] / 2
            z = g['z'] + uz * su * g['along'] / 2 + ux * sv * g['across'] / 2
            pts += [game(x, -4, z), game(x, g['y'] + 6, z)]
    return hull('Crack', pts)


def saddle():
    """The saddle under the natural bridge: a notch out of the rock below the bridge, its floor 10 m down."""
    p = RAMPS[3]['points']
    (sx, sz, y), (ex, ez, _) = p[1], p[-1]
    ux, uz = ex - sx, ez - sz
    length = math.hypot(ux, uz)
    ux, uz = ux / length, uz / length
    mx, mz = (sx + ex) / 2, (sz + ez) / 2
    pts = []
    for d, h in ((-.45, y - 1.6), (.45, y - 1.6), (-.12, y - 11), (.12, y - 11), (-.6, y + 8), (.6, y + 8)):
        for w in (-9, 9):
            pts.append(game(mx + ux * d * length - uz * w, h, mz + uz * d * length + ux * w))
    return hull('Saddle', pts)


def cleft():
    """The cleft of the fall in the cleft mass's east face, from its top down to the grotto, and the grotto."""
    c, f, g = WAY['cleft'], WAY['fall'], WAY['grotto']
    slot = hull('Cleft', [game(c['x'] + dx, y, c['z'] + dz) for dx in (-2.5, 4) for dz in (-c['r'], c['r'])
                          for y in (g['y'] - .2, f['top'] + 6)])
    cave = hull('Grotto', [game(g['x'] + dx, y, g['z'] + dz) for dx in (-2.6, 2) for dz in (-2.2, 2.2) for y in (g['y'] - .1, g['y'] + 3.2)])
    boolean(slot, cave, 'UNION')
    return slot


# ---------------------------------------------------------------- build
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
slabs = [slab(*s) for s in SLABS]
rock = slabs[0]
for s in slabs[1:]:
    boolean(rock, s, 'UNION')
apply(rock, 'BEVEL', width=2.4, segments=3, limit_method='ANGLE', angle_limit=math.radians(15))
boolean(rock, saddle(), 'DIFFERENCE')
boolean(rock, cleft(), 'DIFFERENCE')
for i, r in enumerate(RAMPS):
    boolean(rock, room(r, i), 'DIFFERENCE')
for i, r in enumerate(RAMPS):
    boolean(rock, fill(r, i, rock), 'UNION')
boolean(rock, crack(), 'DIFFERENCE')
rock.name = rock.data.name = 'Crag'
print('ROCK', triangles(rock), 'triangles')



# ---------------------------------------------------------------- the rules' grid
def sample_grid(objs, step=1.0):
    """The rock's height from above on a grid of `step` metres over the crag's bounds, in tenths of a metre; None
    where there is no rock (the sea)."""
    b = WAY['crag']
    w, d = int((b['x1'] - b['x0']) / step) + 1, int((b['z1'] - b['z0']) / step) + 1
    heights = []
    for j in range(d):
        for i in range(w):
            x, z = b['x0'] + i * step, b['z0'] + j * step
            best = None
            for o in objs:
                inv = o.matrix_world.inverted()
                hit, loc, *_ = o.ray_cast(inv @ game(x, 200, z), Vector((0, 0, -1)))
                if hit and (best is None or loc.z > best):
                    best = loc.z
            heights.append(None if best is None or best < -1 else round(best * 10))
    return {'x0': b['x0'], 'z0': b['z0'], 'step': step, 'w': w, 'd': d, 'h': heights}


grid = sample_grid([rock])
GRID_OUT.write_text(json.dumps(grid, separators=(',', ':')) + '\n')
print('GRID', grid['w'], 'x', grid['d'], '->', GRID_OUT.name)


# ---------------------------------------------------------------- the file
def material(name, rgb):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    return m


plain = rock.copy()
plain.data = rock.data.copy()
plain.name = plain.data.name = 'CragPlain'
scene.collection.objects.link(plain)
apply(plain, 'DECIMATE', ratio=min(1, 1500 / triangles(plain)), use_collapse_triangulate=True)
for o in (rock, plain):
    o.data.materials.clear()
    o.data.materials.append(bpy.data.materials.get('Rock') or material('Rock', (.5, .48, .45)))
print('PLAIN', triangles(plain), 'triangles')
if not LOOK:
    for o in bpy.data.objects:
        o.select_set(o.type == 'MESH')
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_normals=True, export_materials='EXPORT')
    print('WROTE', OUT)
