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
Coordinates: the game's (x east, y up, z south), metres; glTF's y up is the game's y. The square's middle and ground
are SQUARE below; isle-meadow's rules own the ground round it.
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
SQUARE = {'x': 0.0, 'z': -180.0, 'y': 2.0, 'r': 15.0}      # the paved round; src/levels/isle/hearth/land.js HEARTH
FIRE = {'r': 2.6}

# The atlas: one swatch per colour, 8 x 8 swatches of 16 px. True colours, under the ash.
COLOURS = {
    'paving': (.62, .58, .52), 'paving2': (.55, .52, .47), 'joint': (.36, .34, .31), 'ash': (.2, .19, .19),
    'firestone': (.42, .39, .36), 'plaster': (.86, .8, .68), 'plaster2': (.8, .72, .6), 'stone': (.6, .57, .52),
    'roof': (.72, .36, .22), 'roof2': (.64, .3, .2), 'wood': (.42, .28, .17), 'shutter': (.36, .44, .5),
    'shutter2': (.5, .36, .24), 'bell': (.55, .42, .2), 'wool': (.9, .86, .76), 'wool2': (.74, .5, .38),
    'wool3': (.56, .62, .7), 'rope': (.5, .44, .34), 'people': (.56, .55, .54), 'cloth': (.5, .48, .47),
    'water': (.16, .2, .22), 'iron': (.2, .2, .21),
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
        u, v = uv_of(colour)
        for f in self.bm.faces[start:]:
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


def gable(w, d, h, over=.45):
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
    rings = [(FIRE['r'] + .4, 4.6, 10), (4.6, 7.2, 16), (7.2, 9.8, 22), (9.8, 12.4, 28), (12.4, r, 34)]
    for k, (r0, r1, n) in enumerate(rings):
        for i in range(n):
            a0, a1 = (i + .04) / n * math.tau, (i + .96) / n * math.tau
            bm = bmesh.new()
            h = .12 + rng.random() * .06
            pts = [(r0 + .05, a0), (r1 - .05, a0), (r1 - .05, a1), (r0 + .05, a1)]
            low = [bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, 0)) for rr, a in pts]
            high = [bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, h)) for rr, a in pts]
            bm.faces.new(high)
            for j in range(4):
                bm.faces.new((low[j], low[(j + 1) % 4], high[(j + 1) % 4], high[j]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            kit.take(bm, 'paving' if (i + k) % 3 else 'paving2', matrix=place(cx, y - .1, cz))
    # The joints between the slabs: one dark disc under them all.
    kit.take(cylinder(r + .2, .08, 48), 'joint', matrix=place(cx, y - .12, cz))
    for i in range(30):
        a = (i + .5) / 30 * math.tau
        kit.take(cube(2.6, .45, .9), 'stone', bevel=.08, matrix=place(cx + math.cos(a) * (r + .5), y - .2, cz + math.sin(a) * (r + .5), -a + math.pi / 2))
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


def house(kit, kind, x, y, z, yaw):
    """Three kinds: a cottage, a tall house of two storeys, a long house with a porch. Front to +z (the square)."""
    m = place(x, y, z, yaw, (rng.uniform(-.01, .01), rng.uniform(-.01, .01)))
    plaster = rng.choice(['plaster', 'plaster2'])
    roof = rng.choice(['roof', 'roof2'])
    shut = rng.choice(['shutter', 'shutter2'])
    crooked = Matrix.Rotation(rng.uniform(-.035, .035), 4, 'Y') @ Matrix.Rotation(rng.uniform(-.02, .02), 4, 'X')
    if kind == 'cottage':
        w, d, h = 6.0, 5.0, 3.4
        kit.take(cube(w, h, d), plaster, bevel=.22, matrix=m)
        kit.take(gable_end(w - .1, d, 2.0), plaster, matrix=m @ Matrix.Translation((0, 0, h)))
        kit.take(gable(w, d, 2.1), roof, matrix=m @ Matrix.Translation((0, 0, h - .05)) @ crooked)
        door(kit, m, -1.2, d / 2 + .02)
        window(kit, m, 1.4, 1.7, d / 2 + .04, shut)
        kit.take(cube(.8, 1.4, .8), 'stone', bevel=.05, matrix=m @ Matrix.Translation(game(2.0, h + 1.2, -.8)))   # chimney
    elif kind == 'tall':
        w, d, h = 5.5, 5.5, 6.2
        kit.take(cube(w, h, d), plaster, bevel=.22, matrix=m)
        kit.take(cube(w + .2, .25, d + .2), 'stone', matrix=m @ Matrix.Translation((0, 0, 3.0)))               # the floor's band
        kit.take(gable_end(w - .1, d, 2.4), plaster, matrix=m @ Matrix.Translation((0, 0, h)))
        kit.take(gable(w, d, 2.5), roof, matrix=m @ Matrix.Translation((0, 0, h - .05)) @ crooked)
        door(kit, m, 0, d / 2 + .02)
        for wx in (-1.6, 1.6):
            window(kit, m, wx, 4.4, d / 2 + .04, shut)
        window(kit, m, 1.7, 1.6, d / 2 + .04, shut)
    else:                                                    # the long house with its porch
        w, d, h = 9.0, 5.0, 3.6
        kit.take(cube(w, h, d), plaster, bevel=.22, matrix=m)
        kit.take(gable_end(w - .1, d, 2.0), plaster, matrix=m @ Matrix.Translation((0, 0, h)))
        kit.take(gable(w, d, 2.1), roof, matrix=m @ Matrix.Translation((0, 0, h - .05)) @ crooked)
        door(kit, m, 0, d / 2 + .02)
        for wx in (-2.8, 2.8):
            window(kit, m, wx, 1.7, d / 2 + .04, shut)
        # The porch: two posts and a lean-to roof over the door.
        for px in (-1.7, 1.7):
            kit.take(cube(.3, 2.6, .3), 'wood', matrix=m @ Matrix.Translation(game(px, 0, d / 2 + 1.6)))
        kit.take(cube(4.4, .18, 2.2), roof, matrix=m @ Matrix.Translation(game(0, 2.6, d / 2 + 1.0)) @ Matrix.Rotation(-.18, 4, 'X'))
    return m


# Where the eleven houses stand round the square: angle (turns from the north-west, clockwise from above), kind,
# distance from the middle. The bell tower stands in the north, the ways leave to the south (the landing) and north.
HOUSES = [(.12, 'tall', 21), (.2, 'cottage', 20), (.28, 'long', 22), (.36, 'cottage', 20.5), (.44, 'tall', 21),
          (.58, 'cottage', 20), (.66, 'long', 22), (.74, 'tall', 21), (.82, 'cottage', 20.5), (.9, 'long', 22.5),
          (.98, 'cottage', 20)]
WAYS = (.5, 0.0)                                             # turns where the ways leave: south (0.5) and north (0.0)


def at(turn, dist):
    a = turn * math.tau - math.pi / 2                        # turn 0 is north (-z)
    return SQUARE['x'] + math.cos(a) * dist, SQUARE['z'] + math.sin(a) * dist


# ---------------------------------------------------------------- the bell tower, the well, the flags, the bench
def tower(kit, x, y, z, yaw):
    m = place(x, y, z, yaw)
    kit.take(cube(4.6, 11, 4.6), 'stone', bevel=.25, matrix=m)
    kit.take(cube(5.0, .4, 5.0), 'stone', bevel=.08, matrix=m @ Matrix.Translation((0, 0, 11)))
    for sx in (-1, 1):                                        # the open belfry: four corner piers
        for sy in (-1, 1):
            kit.take(cube(.9, 3.4, .9), 'stone', bevel=.08, matrix=m @ Matrix.Translation((sx * 1.9, sy * 1.9, 11.4)))
    kit.take(cylinder(.9, 1.4, 12, .45), 'bell', matrix=m @ Matrix.Translation((0, 0, 12.4)))
    kit.take(cube(5.2, .35, 5.2), 'stone', bevel=.08, matrix=m @ Matrix.Translation((0, 0, 14.8)))
    pyramid = bmesh.new()
    bmesh.ops.create_cone(pyramid, cap_ends=True, segments=4, radius1=3.9, radius2=0, depth=3.6)
    bmesh.ops.rotate(pyramid, verts=pyramid.verts, matrix=Matrix.Rotation(math.pi / 4, 3, 'Z'))
    kit.take(pyramid, 'roof', matrix=m @ Matrix.Translation((0, 0, 15.15 + 1.8)))
    door(kit, m, 0, 2.32)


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


# ---------------------------------------------------------------- the stone people in ash cloth
def figure(kit, x, y, z, yaw, tall, child_looking=False, bow=0.0):
    """A grey stone person wrapped in ash cloth: a robe narrowing up, a hooded head, arms under the cloth; no face.
    A child looking for someone holds one hand flat over its eyes."""
    m = place(x, y, z, yaw)
    k = tall / 1.75
    # The robe: wide at the hem, a little narrower at the shoulders, which are round under the cloth.
    kit.take(cylinder(.46 * k, 1.2 * k, 12, .34 * k), 'cloth', matrix=m)
    kit.take(ball(.36 * k), 'cloth', matrix=m @ Matrix.Translation((0, 0, 1.2 * k)) @ Matrix.Scale(1, 4) @ Matrix.Diagonal((1, .8, .55, 1)))
    head = m @ Matrix.Translation((0, -.03 * k, 1.5 * k)) @ Matrix.Rotation(bow, 4, 'X')
    kit.take(ball(.19 * k), 'people', matrix=head)
    # The hood: a rounded cowl over the head and the back of the neck, open in front (no face is needed).
    kit.take(ball(.25 * k), 'cloth', matrix=head @ Matrix.Translation((0, .07 * k, .04 * k)) @ Matrix.Diagonal((1, .95, 1.05, 1)))
    if child_looking:
        # The right arm up, the hand flat at the brow, looking out to the south (its front).
        arm = cylinder(.08 * k, .5 * k, 6)
        kit.take(arm, 'cloth', matrix=m @ Matrix.Translation((.27 * k, -.02 * k, 1.12 * k)) @ Matrix.Rotation(-2.2, 4, 'X') @ Matrix.Rotation(-.5, 4, 'Y'))
        kit.take(cube(.22 * k, .05 * k, .14 * k), 'people', matrix=head @ Matrix.Translation((.04 * k, -.21 * k, .1 * k)))


# ---------------------------------------------------------------- build
bpy.ops.wm.read_factory_settings(use_empty=True)
cx, cz, gy = SQUARE['x'], SQUARE['z'], SQUARE['y']
full = Kit('Hearth')
square(full)
for turn, kind, dist in HOUSES:
    hx, hz = at(turn, dist)
    house(full, kind, hx, gy, hz, facing(hx, hz, cx, cz))
tx, tz = at(.02, 25)
tower(full, tx, gy, tz, facing(tx, tz, cx, cz))
wx, wz = at(.31, 11.5)
well(full, wx, gy, wz)
bench(full, *at(.7, 10.5)[:1], gy, at(.7, 10.5)[1], facing(*at(.7, 10.5), cx, cz))
# Wool flags on lines across the square between poles at its edge: hanging still, the wind is gone.
for t0, t1 in ((.16, .42), (.6, .86), (.95, .23)):
    a, b = pole(full, *at(t0, 16.5)[:1], gy, at(t0, 16.5)[1]), pole(full, *at(t1, 16.5)[:1], gy, at(t1, 16.5)[1])
    flags(full, a, b, gy, sag=1.4, n=11)
# Five stone people round the ashes, of different sizes, facing the cold fire; the child looks south for someone.
for turn, tall, child, bow in ((.08, 1.85, False, .35), (.27, 1.62, False, .5), (.45, 1.25, True, -.15),
                               (.66, 1.78, False, .4), (.84, 1.05, False, .6)):
    px, pz = at(turn, 4.3)
    yaw = facing(px, pz, cx, cz) if not child else facing(px, pz, cx, cz + 40)
    figure(full, px, gy + .1, pz, yaw, tall, child, bow)
hearth = full.finish()

# The plain picture: the square and every house and the tower as plain blocks.
plain = Kit('HearthPlain')
plain.take(cylinder(SQUARE['r'], .2, 24), 'paving', matrix=place(cx, gy - .1, cz))
for turn, kind, dist in HOUSES:
    hx, hz = at(turn, dist)
    w, d, h = {'cottage': (6, 5, 3.4), 'tall': (5.5, 5.5, 6.2), 'long': (9, 5, 3.6)}[kind]
    m = place(hx, gy, hz, facing(hx, hz, cx, cz))
    plain.take(cube(w, h, d), 'plaster', matrix=m)
    plain.take(gable(w, d, 2.2, .3), 'roof', matrix=m @ Matrix.Translation((0, 0, h)))
plain.take(cube(4.6, 15, 4.6), 'stone', matrix=place(tx, gy, tz, facing(tx, tz, cx, cz)))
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
for o in (hearth, plain_obj):
    o.data.materials.append(mat)
    # Shared corners where the bevels round a form, hard edges where it turns: a lighter file, the same look.
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32))
total = len(hearth.data.polygons)
assert total <= 30000 and len(plain_obj.data.polygons) <= 1500, (total, len(plain_obj.data.polygons))
bpy.context.scene['hearth'] = {'x': cx, 'z': cz, 'y': gy, 'r': SQUARE['r'], 'fire': FIRE['r']}
import os
if 'HEARTH_LOOK' not in os.environ:
    for o in bpy.data.objects:
        o.select_set(o.type == 'MESH')
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_extras=True, export_image_format='WEBP')
    import subprocess
    for step in (['weld'], ['quantize'], ['prune']):
        subprocess.run(f'npx --yes @gltf-transform/cli@4 {step[0]} "{OUT}" "{OUT}"', shell=True, check=True, capture_output=True)
    print('WROTE', OUT)
