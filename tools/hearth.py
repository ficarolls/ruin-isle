"""Builds public/hearth.glb: the sleeping Hearth, the village where the first flight ends, as good simple forms.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/hearth.py

From map.png and world.md's Hearth: a round square of old paving 30 m across with a cold fire place in its middle;
eleven houses of three kinds round it (thick bevelled walls, terracotta roofs a little crooked, shutters shut, a door
each), the bell tower, a well, wool flags on lines hanging still, a bench, and five grey people of stone in ash cloth
round the ashes, of different sizes, one of them a child looking for someone behind a hand. Their colours are true
under the ash: the game's ash greys them until the wave of colour comes.

The file: `Hearth` (everything, one material `Hearth` with one small atlas of flat colours, at most 30 000 triangles)
and `HearthPlain` (the square and the houses as blocks, 1 500 triangles, the same material); the scene's extras
`hearth` give the square's middle, its radius and the fire's.
Coordinates: the game's (x east, y up, z south), metres; glTF's y up is the game's y. Every place comes from the
rules' src/levels/isle/hearth/village.js; isle-meadow's rules own the ground round the square.
"""
import math
import random
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'hearth.glb'
# Where everything stands: the rules' numbers (src/levels/isle/hearth/village.js, read through node), so the
# colliders and the picture agree.
import json as _json
import subprocess as _sp
V = _json.loads(_sp.run(['node', '--input-type=module', '-e',
                         "const v = await import('./src/levels/isle/hearth/village.js'); const l = await import('./src/levels/isle/hearth/land.js');"
                         "console.log(JSON.stringify({ square: v.SQUARE, fire: v.FIRE_PLACE, bench: v.BENCH, figures: v.FIGURES, houses: v.HOUSES,"
                         " tower: v.TOWER, well: v.WELL, plinth: v.PLINTH, ground: l.GROUND }));"],
                        cwd=ROOT, check=True, capture_output=True, text=True).stdout)
SQUARE = {'x': V['square']['x'], 'z': V['square']['z'], 'y': V['ground'], 'r': V['square']['r']}
PLINTH = V['plinth']
FIRE = {'r': V['fire']['r']}

# The atlas: one swatch per colour, 8 x 8 swatches of 16 px. True colours, under the ash.
COLOURS = {
    'paving': (.62, .58, .52), 'paving2': (.55, .52, .47), 'joint': (.4, .41, .35), 'ash': (.2, .19, .19),
    'firestone': (.42, .39, .36), 'plaster': (.86, .8, .68), 'plaster2': (.8, .72, .6), 'stone': (.6, .57, .52),
    'roof': (.62, .42, .2), 'roof2': (.46, .31, .21), 'wood': (.42, .28, .17), 'shutter': (.38, .42, .3),
    'shutter2': (.5, .36, .24), 'bell': (.55, .42, .2), 'wool': (.9, .86, .76), 'wool2': (.74, .5, .38),
    'wool3': (.56, .62, .7), 'rope': (.5, .44, .34), 'people': (.56, .55, .54), 'cloth': (.5, .48, .47),
    'water': (.16, .2, .22), 'iron': (.2, .2, .21), 'moss': (.36, .43, .24), 'ashlight': (.72, .71, .69), 'clay': (.6, .42, .3), 'cat': (.5, .5, .5),
}
NAMES = list(COLOURS)
GRIDN, CELL = 8, 16
rng = random.Random(30)


def game(x, y, z):
    return Vector((x, -z, y))


def uv_of(colour):
    i = NAMES.index(colour)
    u, v = i % GRIDN, i // GRIDN
    return ((u + .5) / GRIDN, 1 - (v + .5) / GRIDN)


class Kit:
    """Builds one mesh piece by piece; every piece one colour of the atlas."""

    def __init__(self, name):
        self.name, self.bm = name, bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UV')

    def take(self, bm, colour, bevel=0.0, matrix=None):
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
        if matrix is not None:
            bmesh.ops.transform(bm, matrix=matrix, verts=bm.verts)
        mesh = bpy.data.meshes.new('tmp')
        bm.to_mesh(mesh)
        bm.free()
        start = len(self.bm.faces)
        self.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
        self.bm.faces.ensure_lookup_table()
        for f in self.bm.faces[start:]:
            u, v = uv_of(colour(f) if callable(colour) else colour)
            for loop in f.loops:
                loop[self.uv].uv = (u, v)

    def finish(self):
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        print(self.name, len(mesh.polygons), 'triangles')
        return obj


def cube(w, h, d):
    """A box w (x) by h (y, up) by d (z), its foot's middle at the origin, in game axes."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=Vector((w, d, h)), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector((0, 0, h / 2)), verts=bm.verts)
    return bm


def cylinder(r, h, segments=12, r_top=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=r, radius2=r if r_top is None else r_top, depth=h)
    bmesh.ops.translate(bm, vec=Vector((0, 0, h / 2)), verts=bm.verts)
    return bm


def ball(r, subdivisions=2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=r)
    return bm


def place(x, y, z, yaw=0.0, tilt=(0, 0)):
    """The matrix that stands a piece at game (x, y, z), turned `yaw` radians about up (0 = its front to +z, south)."""
    return (Matrix.Translation(game(x, y, z)) @ Matrix.Rotation(-yaw, 4, 'Z')
            @ Matrix.Rotation(tilt[0], 4, 'X') @ Matrix.Rotation(tilt[1], 4, 'Y'))


def gable(w, d, h, over=.45, rows=0, sag=0.0):
    """A gable roof over a w x d house: its ridge along w (x), eaves `over` past the walls. With `rows`, each slope is
    rows of tiles in large soft steps, the lowest (the eave) thickest, and the ridge sags `sag` m in its middle."""
    if not rows:
        return _slab_gable(w, d, h, over)
    bm = bmesh.new()
    W, D = w / 2 + over, d / 2 + over
    for side in (-1, 1):
        for r in range(rows):
            t0, t1 = r / rows, (r + 1) / rows
            th = .32 if r == 0 else .2
            for seg in range(2):                              # along the ridge, so the sag can bend it
                x0, x1 = -W + 2 * W * seg / 2, -W + 2 * W * (seg + 1) / 2
                def at(x, t):
                    s = sag * (1 - (2 * x / (2 * W)) ** 2) * t
                    return (x, side * D * (1 - t), h * t - s)
                a, b = at(x0, t0), at(x1, t0)
                c, e = at(x1, t1 + .06), at(x0, t1 + .06)
                low = [bm.verts.new(p) for p in (a, b, c, e)]
                high = [bm.verts.new((p[0], p[1], p[2] + th)) for p in (a, b, c, e)]
                bm.faces.new(high if side > 0 else high[::-1])
                bm.faces.new(low[::-1] if side > 0 else low)
                for i in range(4):
                    j = (i + 1) % 4
                    bm.faces.new((low[i], low[j], high[j], high[i]) if side > 0 else (low[j], low[i], high[i], high[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def _slab_gable(w, d, h, over=.45):
    """A gable roof over a w x d house: its ridge along w (x), eaves `over` past the walls; a slab of some thickness."""
    bm = bmesh.new()
    t = .22
    W, D = w / 2 + over, d / 2 + over
    for side in (-1, 1):
        a = [(-W, side * D, 0), (W, side * D, 0), (W, 0, h), (-W, 0, h)]
        b = [(x, y, z + t) for x, y, z in a]
        va, vb = [bm.verts.new(p) for p in a], [bm.verts.new(p) for p in b]
        bm.faces.new(va[::-1] if side > 0 else va)
        bm.faces.new(vb if side > 0 else vb[::-1])
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((va[i], va[j], vb[j], vb[i]) if side > 0 else (va[j], va[i], vb[i], vb[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def gable_end(w, d, h):
    """The triangle of wall under a gable, at both ends."""
    bm = bmesh.new()
    for x in (-w / 2, w / 2):
        vs = [bm.verts.new((x, -d / 2, 0)), bm.verts.new((x, d / 2, 0)), bm.verts.new((x, 0, h))]
        bm.faces.new(vs if x > 0 else vs[::-1])
    return bm


def facing(x, z, tx, tz):
    """The yaw that turns a piece's front (+z at yaw 0) from (x, z) toward (tx, tz)."""
    return math.atan2(-(tx - x), tz - z)


# ---------------------------------------------------------------- the square and its cold fire place
def square(kit):
    cx, cz, y, r = SQUARE['x'], SQUARE['z'], SQUARE['y'], SQUARE['r']
    # Old paving in rings of worn slabs, each a little proud or sunk, two tones; a kerb of larger stones round it.
    # Small slabs near the fire, large ones at the edge (a third of the size toward the middle); grass in the joints.
    rings = [(FIRE['r'] + .4, 4.0, 16), (4.0, 5.4, 24), (5.4, 7.0, 30), (7.0, 8.8, 30), (8.8, 10.9, 30), (10.9, 13.0, 32), (13.0, r, 34)]
    for k, (r0, r1, n) in enumerate(rings):
        for i in range(n):
            a0, a1 = (i + .04) / n * math.tau, (i + .96) / n * math.tau
            bm = bmesh.new()
            h = .08 + rng.random() * .04
            pts = [(r0 + .05, a0), (r1 - .05, a0), (r1 - .05, a1), (r0 + .05, a1)]
            low = [bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, 0)) for rr, a in pts]
            high = [bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, h)) for rr, a in pts]
            bm.faces.new(high)
            for j in range(4):
                bm.faces.new((low[j], low[(j + 1) % 4], high[(j + 1) % 4], high[j]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            kit.take(bm, 'paving' if (i + k) % 3 else 'paving2', matrix=place(cx, y - .02, cz))
    # The joints between the slabs: ash with a little grass, 2-6 cm under the slabs' tops (the ground is at y).
    kit.take(cylinder(r + .2, .14, 48), 'joint', matrix=place(cx, y - .1, cz))
    for i in range(30):
        a = (i + .5) / 30 * math.tau
        kit.take(cube(2.6, .45, .9), 'stone', matrix=place(cx + math.cos(a) * (r + .5), y - .2, cz + math.sin(a) * (r + .5), -a + math.pi / 2))
    # The fire place: a ring of hearth stones round a bed of cold ash, a few black logs.
    kit.take(cylinder(FIRE['r'], .18, 20), 'ash', matrix=place(cx, y, cz))
    for i in range(16):
        a = i / 16 * math.tau
        kit.take(cube(.85, .32 + rng.random() * .12, .55), 'firestone', bevel=.13,
                 matrix=place(cx + math.cos(a) * FIRE['r'], y, cz + math.sin(a) * FIRE['r'], -a + math.pi / 2))
    for i in range(4):
        a = i / 4 * math.pi + .3
        log = cylinder(.17, 2.2, 6)
        kit.take(log, 'iron', matrix=place(cx + math.cos(a) * .3, y + .25, cz + math.sin(a) * .3, a) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((0, 0, -1.1)))


# ---------------------------------------------------------------- the houses
def window(kit, m, x, y, z, shut='shutter'):
    """A window shut: two shutter leaves proud of the wall, a sill under them."""
    kit.take(cube(1.05, 1.1, .12), shut, bevel=.03, matrix=m @ Matrix.Translation(game(x, y, z)))
    kit.take(cube(1.3, .1, .3), 'stone', matrix=m @ Matrix.Translation(game(x, y - .12, z)))


def door(kit, m, x, z):
    kit.take(cube(1.2, 2.1, .14), 'wood', bevel=.03, matrix=m @ Matrix.Translation(game(x, 0, z)))
    kit.take(cube(1.6, .25, .4), 'stone', matrix=m @ Matrix.Translation(game(x, 2.1, z)))


def quoins(kit, m, w, d, h):
    """Stone showing at the corners where the plaster has worn: blocks in turn long and short."""
    for sx in (-1, 1):
        for sz in (-1,):                                      # the corners that face the square
            for i in range(int(h / .55)):
                long_ = i % 2 == 0
                kit.take(cube(.62 if long_ else .38, .5, .38 if long_ else .62), 'stone',
                         matrix=m @ Matrix.Translation((sx * (w / 2 - .12), sz * (d / 2 - .12), .02 + i * .55)))


def house(kit, kind, x, y, z, yaw, plinth=0.0):
    """Three kinds: a cottage, a tall house of two storeys, a long house with a porch. Front to +z (the square).
    A plinth of stone lifts the houses toward the north, the walls and .4 m round them (village.js PLINTH), with steps
    down to the square before the door, at most .9 m out: all of it inside the house's solid in the rules, and the
    roads between the houses free of stone."""
    if plinth > .05:
        base = place(x, y, z, yaw)
        w0, d0 = {'cottage': (6.0, 5.0), 'tall': (5.5, 5.5)}.get(kind, (9.0, 5.0))
        kit.take(cube(w0 + 2 * PLINTH['margin'], plinth, d0 + 2 * PLINTH['margin']), 'stone', bevel=.1, matrix=base)
        n = max(1, round(plinth / .3))
        door_x, front, deep = (-1.2 if kind == 'cottage' else 0.0), d0 / 2 + PLINTH['margin'], PLINTH['steps'] / n
        for i in range(n):
            kit.take(cube(1.8, plinth * (1 - i / n), deep), 'paving2', matrix=base @ Matrix.Translation(game(door_x, 0, front + deep * (i + .5))))
    y = y + plinth
    m = place(x, y, z, yaw, (rng.uniform(-.01, .01), rng.uniform(-.01, .01)))
    plaster = rng.choice(['plaster', 'plaster2'])
    roof = rng.choice(['roof', 'roof2'])
    shut = rng.choice(['shutter', 'shutter2', 'wood'])
    crooked = Matrix.Rotation(rng.uniform(-.035, .035), 4, 'Y') @ Matrix.Rotation(rng.uniform(-.02, .02), 4, 'X')
    if kind == 'cottage':
        w, d, h = 6.0, 5.0, 3.4
        kit.take(cube(w, h, d), plaster, bevel=.22, matrix=m)
        quoins(kit, m, w, d, h)
        kit.take(gable_end(w - .1, d, 2.0), plaster, matrix=m @ Matrix.Translation((0, 0, h)))
        kit.take(gable(w, d, 2.1, .55, rows=4, sag=.16), roof, matrix=m @ Matrix.Translation((0, 0, h - .05)) @ crooked)
        door(kit, m, -1.2, d / 2 + .02)
        window(kit, m, 1.4, 1.7, d / 2 + .04, shut)
        kit.take(cube(.8, 1.4, .8), 'stone', bevel=.05, matrix=m @ Matrix.Translation(game(2.0, h + 1.2, -.8)))   # chimney
    elif kind == 'tall':
        w, d, h = 5.5, 5.5, 6.2
        kit.take(cube(w, h, d), plaster, bevel=.22, matrix=m)
        kit.take(cube(w + .2, .25, d + .2), 'stone', matrix=m @ Matrix.Translation((0, 0, 3.0)))               # the floor's band
        quoins(kit, m, w, d, h)
        kit.take(gable_end(w - .1, d, 2.4), plaster, matrix=m @ Matrix.Translation((0, 0, h)))
        kit.take(gable(w, d, 2.5, .55, rows=5, sag=.2), roof, matrix=m @ Matrix.Translation((0, 0, h - .05)) @ crooked)
        door(kit, m, 0, d / 2 + .02)
        for wx in (-1.6, 1.6):
            window(kit, m, wx, 4.4, d / 2 + .04, shut)
        window(kit, m, 1.7, 1.6, d / 2 + .04, shut)
    else:                                                    # the long house with its porch
        w, d, h = 9.0, 5.0, 3.6
        kit.take(cube(w, h, d), plaster, bevel=.22, matrix=m)
        quoins(kit, m, w, d, h)
        kit.take(gable_end(w - .1, d, 2.0), plaster, matrix=m @ Matrix.Translation((0, 0, h)))
        kit.take(gable(w, d, 2.1, .55, rows=4, sag=.28), roof, matrix=m @ Matrix.Translation((0, 0, h - .05)) @ crooked)
        door(kit, m, 0, d / 2 + .02)
        for wx in (-2.8, 2.8):
            window(kit, m, wx, 1.7, d / 2 + .04, shut)
        # The porch: two posts and a lean-to roof over the door.
        for px in (-1.7, 1.7):
            kit.take(cube(.3, 2.6, .3), 'wood', matrix=m @ Matrix.Translation(game(px, 0, d / 2 + 1.6)))
        kit.take(cube(4.4, .18, 2.2), roof, matrix=m @ Matrix.Translation(game(0, 2.6, d / 2 + 1.0)) @ Matrix.Rotation(-.18, 4, 'X'))
    # Moss on some roofs, where the north side stays damp; a step of stone before every door.
    if rng.random() < .55:
        for i in range(3):
            kit.take(cube(rng.uniform(.8, 1.6), .14, rng.uniform(.5, 1.0)), 'moss',
                     matrix=m @ Matrix.Translation(game(rng.uniform(-2, 2), h + .9, -rng.uniform(.6, 1.8))) @ Matrix.Rotation(.62, 4, 'X'))
    kit.take(cube(1.8, .2, .8), 'stone', bevel=.04, matrix=m @ Matrix.Translation(game(0 if kind != 'cottage' else -1.2, 0, d / 2 + .45)))
    # A drift of ash against the walls, the wind's last work.
    for side in (-1, 1):
        drift = gable(w * .36, .7, .22, 0)
        kit.take(drift, 'ash', matrix=m @ Matrix.Translation(game(side * w * .3, 0, d / 2 + .2)))
    return m


def at(turn, dist):
    a = turn * math.tau - math.pi / 2                        # turn 0 is north (-z)
    return SQUARE['x'] + math.cos(a) * dist, SQUARE['z'] + math.sin(a) * dist


# ---------------------------------------------------------------- the bell tower, the well, the flags, the bench
def tower(kit, x, y, z, yaw):
    m = place(x, y, z, yaw)
    kit.take(cube(3.7, 11, 3.7), 'stone', bevel=.22, matrix=m)
    kit.take(cube(4.1, .4, 4.1), 'stone', bevel=.08, matrix=m @ Matrix.Translation((0, 0, 11)))
    for sx in (-1, 1):                                        # the open belfry: four corner piers
        for sy in (-1, 1):
            kit.take(cube(.75, 3.4, .75), 'stone', bevel=.07, matrix=m @ Matrix.Translation((sx * 1.55, sy * 1.55, 11.4)))
    kit.take(cylinder(.75, 1.2, 12, .38), 'bell', matrix=m @ Matrix.Translation((0, 0, 12.4)))
    kit.take(cube(4.3, .35, 4.3), 'stone', bevel=.08, matrix=m @ Matrix.Translation((0, 0, 14.8)))
    pyramid = bmesh.new()
    bmesh.ops.create_cone(pyramid, cap_ends=True, segments=4, radius1=3.2, radius2=0, depth=3.8)
    bmesh.ops.rotate(pyramid, verts=pyramid.verts, matrix=Matrix.Rotation(math.pi / 4, 3, 'Z'))
    kit.take(pyramid, 'roof', matrix=m @ Matrix.Translation((0, 0, 15.15 + 1.9)))
    door(kit, m, 0, 1.87)


def well(kit, x, y, z):
    m = place(x, y, z)
    ring = bmesh.new()
    bmesh.ops.create_cone(ring, cap_ends=True, segments=14, radius1=1.25, radius2=1.25, depth=.9)
    bmesh.ops.translate(ring, vec=Vector((0, 0, .45)), verts=ring.verts)
    kit.take(ring, 'stone', bevel=.06, matrix=m)
    kit.take(cylinder(1.0, .05, 14), 'water', matrix=m @ Matrix.Translation((0, 0, .7)))
    for sx in (-1, 1):
        kit.take(cube(.22, 2.3, .22), 'wood', matrix=m @ Matrix.Translation((sx * 1.05, 0, 0)))
    kit.take(gable(2.4, 1.6, .7, .2), 'roof2', matrix=m @ Matrix.Translation((0, 0, 2.25)))
    kit.take(cube(2.1, .12, .12), 'wood', matrix=m @ Matrix.Translation((0, 0, 1.9)))
    kit.take(cylinder(.22, .3, 8), 'wood', matrix=m @ Matrix.Translation((.2, 0, 1.25)))


def flags(kit, a, b, y0, sag=1.0, n=9):
    """A line from a to b (game x, y, z) sagging `sag` m, wool pennants hanging still from it."""
    pts = []
    for i in range(n + 1):
        t = i / n
        p = [a[k] + (b[k] - a[k]) * t for k in range(3)]
        p[1] -= sag * 4 * t * (1 - t)
        pts.append(p)
    for p, q in zip(pts, pts[1:]):
        d = Vector((q[0] - p[0], q[1] - p[1], q[2] - p[2]))
        rope = cylinder(.035, d.length, 4)
        rot = Vector((0, 0, 1)).rotation_difference(game(*d) - game(0, 0, 0)).to_matrix().to_4x4()
        kit.take(rope, 'rope', matrix=Matrix.Translation(game(*p)) @ rot)
    for i, p in enumerate(pts[1:-1]):
        flag = bmesh.new()
        for off in (.01, -.01):                              # two sides: wool is seen from both
            v = [flag.verts.new(c) for c in ((-.32, off, 0), (.32, off, 0), (0, off, -.75))]
            flag.faces.new(v if off > 0 else v[::-1])
        yaw = math.atan2(b[0] - a[0], -(b[2] - a[2]))
        kit.take(flag, ['wool', 'wool2', 'wool3'][i % 3], matrix=Matrix.Translation(game(*p)) @ Matrix.Rotation(yaw, 4, 'Z'))


def pole(kit, x, y, z, h=5.2):
    kit.take(cylinder(.12, h, 6), 'wood', matrix=place(x, y, z))
    return (x, y + h - .2, z)


def bench(kit, x, y, z, yaw):
    m = place(x, y, z, yaw)
    kit.take(cube(2.4, .14, .5), 'wood', bevel=.03, matrix=m @ Matrix.Translation((0, 0, .45)))
    for sx in (-.95, .95):
        kit.take(cube(.18, .45, .45), 'wood', matrix=m @ Matrix.Translation((sx, 0, 0)))


# ---------------------------------------------------------------- things of wood and clay (each its own, by name)
BREAKABLE = []


def breakable(name, build, x, y, z, yaw=0.0):
    """A thing of wood or clay as its own mesh named `breakable-<name>-<n>`, so the rules can make it break."""
    kit = Kit(f'breakable-{name}-{sum(1 for b in BREAKABLE if b[0] == name) + 1}')
    build(kit, place(x, y, z, yaw))
    BREAKABLE.append((name, kit))


def barrel(kit, m):
    kit.take(cylinder(.42, 1.0, 10, .38), 'wood', matrix=m)
    for hz in (.2, .8):
        kit.take(cylinder(.44, .06, 10), 'iron', matrix=m @ Matrix.Translation((0, 0, hz)))


def pot(kit, m):
    kit.take(cylinder(.3, .55, 9, .2), 'clay', matrix=m)
    kit.take(cylinder(.22, .12, 9), 'clay', matrix=m @ Matrix.Translation((0, 0, .55)))


def woodpile(kit, m):
    for row in range(3):
        for i in range(5 - row):
            log = cylinder(.16, 1.6, 6)
            kit.take(log, 'wood', matrix=m @ Matrix.Translation((-.8, (i - (4 - row) / 2) * .34, .17 + row * .3)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))


def cart(kit, m):
    kit.take(cube(2.2, .25, 1.3), 'wood', bevel=.04, matrix=m @ Matrix.Translation((0, 0, .7)))
    for sy in (-1, 1):
        kit.take(cube(2.2, .4, .08), 'wood', matrix=m @ Matrix.Translation((0, sy * .62, .95)))
        wheel = cylinder(.55, .1, 12)
        kit.take(wheel, 'wood', matrix=m @ Matrix.Translation((.2, sy * .75, .55)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((0, 0, -.05)))
    kit.take(cube(1.6, .08, .08), 'wood', matrix=m @ Matrix.Translation((-1.8, 0, .6)) @ Matrix.Rotation(-.25, 4, 'Y'))


# ---------------------------------------------------------------- the five
def dress(kit, p, x, y, z, toward):
    """One of the five: its posed body in grey stone with ash on what looks up and a little moss low down, a shawl
    over its head and shoulders so that no one knows it by its hair; its front (+X) turned toward `toward`."""
    from mathutils import Matrix as Mx
    yaw = math.atan2(-(toward[1] - z), toward[0] - x)          # Blender's angle of the way it looks
    m = Matrix.Translation(game(x, y, z)) @ Mx.Rotation(yaw, 4, 'Z')
    bm = bmesh.new()
    vs = [bm.verts.new(tuple(c)) for c in p['co']]
    for t in p['tris']:
        try:
            bm.faces.new([vs[i] for i in t])
        except ValueError:
            pass
    # The body came from a file with its seams split: one skin again, so its round normals are shared.
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.003)
    ground = game(x, y, z).z

    def stone(f):
        # Grey stone; ash settled on what looks up high (shoulders, the head), a little moss low down.
        c = f.calc_center_median()
        if f.normal.z > .55 and c.z - ground > .9:
            return 'ashlight'
        if c.z - ground < .22 and (int(c.x * 7) + int(c.y * 5)) % 3 == 0:
            return 'moss'
        return 'people'
    kit.take(bm, stone, matrix=m)
    mk = p['marks']
    chest, head = (Vector(tuple(mk[k])) for k in ('chest', 'head'))
    k = p['tall'] / 1.75
    # Only a shawl over the head and the shoulders: their own coats, skirts and legs stay as they are.
    kit.take(ball(.33 * k, 2), stone, matrix=m @ Matrix.Translation((chest.x - .06 * k, chest.y, chest.z + .1 * k)) @ Matrix.Diagonal((.78, 1.18, .5, 1)))
    kit.take(ball(.235 * k, 2), stone, matrix=m @ Matrix.Translation((head.x - .05 * k, head.y, head.z + .05 * k)) @ Matrix.Diagonal((1.05, 1.02, 1.12, 1)))


# ---------------------------------------------------------------- build
import sys as _sys
_sys.path.insert(0, str(Path(__file__).resolve().parent))
from hearth_people import people  # noqa: E402  (each body loads into a fresh scene: before the rest)
PEOPLE = {p['name']: p for p in people()}
bpy.ops.wm.read_factory_settings(use_empty=True)
cx, cz, gy = SQUARE['x'], SQUARE['z'], SQUARE['y']
full = Kit('Hearth')
square(full)


for h in V['houses']:
    house(full, h['kind'], h['x'], gy, h['z'], facing(h['x'], h['z'], cx, cz), h['plinth'])
tx, tz = V['tower']['x'], V['tower']['z']                     # a little off the axis: the temple's outline stays free behind it
tower(full, tx, gy + V['tower']['plinth'], tz, facing(tx, tz, cx, cz))
full.take(cube(5, V['tower']['plinth'], 5), 'stone', bevel=.1, matrix=place(tx, gy, tz))
well(full, V['well']['x'], gy, V['well']['z'])
bx, bz = V['bench']['x'], V['bench']['z']
bench(full, bx, gy, bz, facing(bx, bz, cx, cz))
# Wool flags on lines across the square between poles at its edge: hanging still, the wind is gone.
for t0, t1 in ((.16, .42), (.6, .86), (.9, .1)):
    (ax, az), (bx2, bz2) = at(t0, 16.5), at(t1, 16.5)
    flags(full, pole(full, ax, gy, az), pole(full, bx2, gy, bz2), gy, sag=1.4, n=11)
# A low wall by the well with a cat of stone asleep on it.
lx, lz = at(.35, 16.2)
full.take(cube(4, .9, .6), 'stone', bevel=.08, matrix=place(lx, gy, lz, facing(lx, lz, cx, cz) + math.pi / 2))
full.take(ball(.22), 'cat', matrix=place(lx, gy + 1.08, lz) @ Matrix.Diagonal((1.6, .9, .75, 1)))
full.take(ball(.13), 'cat', matrix=place(lx + .3, gy + 1.2, lz))
# Things of wood and clay by the houses, each its own to break.
for i, (turn, dist) in enumerate([(.17, 17.4), (.33, 17.8), (.62, 17.5), (.79, 17.6), (.93, 17.2)]):
    x_, z_ = at(turn, dist)
    breakable('barrel', barrel, x_, gy, z_)
    x2, z2 = at(turn + .015, dist + .3)
    breakable('pot', pot, x2, gy, z2)
for turn in (.36, .65):
    x_, z_ = at(turn, 18)
    breakable('woodpile', woodpile, x_, gy, z_, facing(x_, z_, cx, cz))
x_, z_ = at(.6, 17)
breakable('cart', cart, x_, gy, z_, facing(x_, z_, cx, cz) + 1.2)
# The five round the ashes, of different sizes; the child, on tiptoe, looks south for someone. Their own mesh, round.
folk = Kit('HearthPeople')
for f in V['figures']:
    name, px, pz = f['name'], f['x'], f['z']
    if name == 'away':
        toward = (px + (px - cx), pz + (pz - cz))
    elif name == 'child':
        toward = (px, pz + 30)
    else:
        toward = (cx, cz)
    dress(folk, PEOPLE[name], px, gy + .1, pz, toward)
hearth = full.finish()
people_obj = folk.finish()
broken = [kit.finish() for _, kit in BREAKABLE]

# The plain picture: the square and every house and the tower as plain blocks.
plain = Kit('HearthPlain')
plain.take(cylinder(SQUARE['r'], .2, 24), 'paving', matrix=place(cx, gy - .1, cz))
for hh in V['houses']:
    hx, hz, w, d, h = hh['x'], hh['z'], hh['w'], hh['d'], hh['h']
    m = place(hx, gy + hh['plinth'], hz, facing(hx, hz, cx, cz))
    plain.take(cube(w, h, d), 'plaster', matrix=m)
    plain.take(gable(w, d, 2.2, .3), 'roof', matrix=m @ Matrix.Translation((0, 0, h)))
plain.take(cube(3.7, 15 + V['tower']['plinth'], 3.7), 'stone', matrix=place(tx, gy, tz, facing(tx, tz, cx, cz)))
plain_obj = plain.finish()

# One material over one small atlas of flat colours.
pixels = np.zeros((GRIDN * CELL, GRIDN * CELL, 4), dtype=np.float32)
pixels[..., 3] = 1
for i, name in enumerate(NAMES):
    u, v = i % GRIDN, i // GRIDN
    rows = slice((GRIDN - 1 - v) * CELL, (GRIDN - v) * CELL)
    pixels[rows, u * CELL:(u + 1) * CELL, :3] = COLOURS[name]
image = bpy.data.images.new('HearthAtlas', GRIDN * CELL, GRIDN * CELL)
image.pixels[:] = pixels.ravel()
image.file_format = 'PNG'
mat = bpy.data.materials.new('Hearth')
mat.use_nodes = True
tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
tex.image, tex.interpolation = image, 'Closest'
mat.node_tree.links.new(tex.outputs['Color'], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
for o in (hearth, people_obj, plain_obj, *broken):
    o.data.materials.append(mat)
    # Shared corners where the bevels round a form, hard edges where it turns: a lighter file, the same look.
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(180 if o is people_obj else 50))
total = len(hearth.data.polygons) + len(people_obj.data.polygons)
assert total <= 30000 and len(plain_obj.data.polygons) <= 1500, (total, len(plain_obj.data.polygons))
bpy.context.scene['hearth'] = {'x': cx, 'z': cz, 'y': gy, 'r': SQUARE['r'], 'fire': FIRE['r']}
import os
if 'HEARTH_LOOK' not in os.environ:
    for o in bpy.data.objects:
        o.select_set(o.type == 'MESH')
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_extras=True, export_image_format='WEBP')
    import subprocess
    for step in ('weld', 'quantize --quantize-normal 8 --quantize-texcoord 8', 'prune'):
        subprocess.run(f'npx --yes @gltf-transform/cli@4 {step.split()[0]} "{OUT}" "{OUT}" {" ".join(step.split()[1:])}', shell=True, check=True, capture_output=True)
    # Packed by the vigil's recipe (Meshopt high), as the game loads it.
    from finish_glb import finish_glb
    finish_glb(OUT, animated=False)
    print('WROTE', OUT)
