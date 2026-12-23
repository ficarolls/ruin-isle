"""Builds public/far.glb: the isle's horizon, the places one sees from afar before one goes there.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/far.py

Few large forms with strong outlines, as map.png, 02-meadow.png and world-A.png draw them, at their places on the isle
(the game's coordinates, so a view adds them as they are), every vertex coloured by its role (the plain picture's
`_tint`, glTF COLOR_0):
- `Tree` and `TreeCrown`: the giant tree of the forest on its plateau; the crown is its own mesh, ash grey now, so
  its colour can turn gold when the forest's fire is lit.
- `Mountain`: two peaks with an arch between them and the round hole under it, facing south-west to the meadow.
- `Temple`: the temple of world-A.png on its peak: the pale front with the great arch, arcaded wings, three towers,
  the long stair straight down the peak.
- `Village`: the Hearth's village round its square, grey and unlit.
- `Wrecks`: hulls sunk aslant in the bay, masts and yards out of the water.
At most 4 000 triangles in all, 150 KB; no normals in the file (the faces are flat: the game makes them).
"""
import math
import random
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'far.glb'

C = {'rock': (.34, .34, .38), 'dark': (.25, .25, .3), 'bark': (.22, .2, .21), 'crown': (.47, .48, .5),
     'land': (.33, .35, .34), 'stone': (.47, .46, .48), 'pale': (.72, .7, .73), 'roof': (.5, .38, .34),
     'hull': (.27, .24, .23), 'hole': (.16, .16, .2), 'grass': (.36, .4, .34)}


def game(x, y, z):
    return Vector((x, -z, y))


class Part:
    """One mesh being built: geometry added piece by piece, each piece one colour."""

    def __init__(self, name):
        self.name, self.bm = name, bmesh.new()
        self.color = self.bm.loops.layers.float_color.new('Col')     # linear floats, written to the file as they are

    def add(self, bm, tint):
        """Joins a finished bmesh in, coloured `tint`."""
        mesh = bpy.data.meshes.new('tmp')
        bm.to_mesh(mesh)
        bm.free()
        start = len(self.bm.faces)
        self.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
        self.bm.faces.ensure_lookup_table()
        for f in self.bm.faces[start:]:
            for loop in f.loops:
                loop[self.color] = (*C[tint], 1)

    def finish(self):
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        mesh.color_attributes.active_color = mesh.color_attributes['Col']
        mesh.color_attributes.render_color_index = mesh.color_attributes.active_color_index
        for p in mesh.polygons:
            p.use_smooth = False
        print(self.name, len(mesh.polygons), 'triangles')
        return obj


def lump(x, y, z, r, sx=1, sy=1, sz=1, rough=.22, detail=1, seed=1, flat=False):
    """A rough lump of rock or leaves: an icosphere pushed in and out, flat-faced, stretched; flat below if `flat`."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=r)
    rng = random.Random(seed)
    for v in bm.verts:
        k = 1 + (rng.random() - .5) * 2 * rough
        p = v.co * k
        up = p.z * sy
        if flat and up < 0:
            up *= .15
        v.co = game(x + p.x * sx, y + up, z + p.y * sz)
    return bm


def tube(points, radii, sides=5):
    """A tapered tube along game points [x, y, z]: trunks, branches, masts."""
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(points):
        a, b = Vector(points[max(0, i - 1)]), Vector(points[min(len(points) - 1, i + 1)])
        ahead = (b - a).normalized()
        up = Vector((0, 1, 0)) if abs(ahead.y) < .95 else Vector((1, 0, 0))
        side = ahead.cross(up).normalized()
        up = side.cross(ahead).normalized()
        ring = []
        for k in range(sides):
            t = k / sides * math.tau
            q = Vector(p) + side * math.cos(t) * radii[i] + up * math.sin(t) * radii[i]
            ring.append(bm.verts.new(game(*q)))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((r0[k], r0[(k + 1) % sides], r1[(k + 1) % sides], r1[k]))
    bm.faces.new(rings[-1])
    return bm


def box(x, y, z, w, h, d, yaw=0, top=1.0):
    """A box from its middle and sizes, turned by `yaw` (radians), its top `top` times as wide (a taper)."""
    bm = bmesh.new()
    c, s = math.cos(yaw), math.sin(yaw)
    corners = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    ring = lambda yy, k: [bm.verts.new(game(x + (u * c - v * s) * k, yy, z + (u * s + v * c) * k)) for u, v in corners]
    low, high = ring(y - h / 2, 1), ring(y + h / 2, top)
    bm.faces.new(low[::-1])
    bm.faces.new(high)
    for i in range(4):
        bm.faces.new((low[i], low[(i + 1) % 4], high[(i + 1) % 4], high[i]))
    return bm


def roof(x, y, z, w, h, d, yaw=0):
    """A pitched roof over a w x d house at height y, its ridge along w."""
    bm = bmesh.new()
    c, s = math.cos(yaw), math.sin(yaw)
    p = lambda u, yy, v: bm.verts.new(game(x + u * c - v * s, yy, z + u * s + v * c))
    a, b, cc, dd = p(-w / 2, y, -d / 2), p(w / 2, y, -d / 2), p(w / 2, y, d / 2), p(-w / 2, y, d / 2)
    r0, r1 = p(-w / 2, y + h, 0), p(w / 2, y + h, 0)
    for f in ((a, b, r1, r0), (cc, dd, r0, r1), (a, r0, dd), (b, cc, r1), (a, dd, cc, b)):
        bm.faces.new(f)
    return bm


def spire(x, y, z, r, h, sides=4):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r, radius2=0, depth=h)
    for v in bm.verts:
        v.co = game(x + v.co.x, y + h / 2 + v.co.z, z + v.co.y)
    return bm


def ring(x, y, z, r, tube_r, face, segments=16, sides=7):
    """A standing ring, its hole looking along the compass angle `face` (radians, as the game's models.js)."""
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, segments=sides, radius=tube_r)
    prof = [v.co.copy() for v in bm.verts]
    bm.free()
    bm = bmesh.new()
    rings = []
    # The ring's own plane: across the face (a) and up; its hole looks along (cos face, sin face).
    ax, az = -math.sin(face), math.cos(face)
    fx, fz = math.cos(face), math.sin(face)
    for k in range(segments):
        t = k / segments * math.tau
        cx, cy = math.cos(t) * r, math.sin(t) * r
        out = Vector((math.cos(t), math.sin(t)))
        rr = []
        for p in prof:
            u = cx + out.x * p.x
            w = cy + out.y * p.x
            q = (x + ax * u + fx * p.y, y + w, z + az * u + fz * p.y)
            rr.append(bm.verts.new(game(*q)))
        rings.append(rr)
    for i in range(segments):
        r0, r1 = rings[i], rings[(i + 1) % segments]
        for k in range(sides):
            bm.faces.new((r0[k], r0[(k + 1) % sides], r1[(k + 1) % sides], r1[k]))
    return bm


def sized(obj, at, k):
    """A model drawn at the size of the pictures' idea, made smaller round its own foot."""
    x, z = at
    obj.data.transform(Matrix.Translation(game(x, 0, z)) @ Matrix.Scale(k, 4) @ Matrix.Translation(-game(x, 0, z)))


# ---------------------------------------------------------------- the giant tree
TREE, TREE_K = (-135, -245), .83


def giant_tree():
    x, z = TREE
    rng = random.Random(77)
    tree, crown = Part('Tree'), Part('TreeCrown')
    # The forest's land: a plateau of cliffs with the dome of lesser trees on it.
    tree.add(lump(x, 4, z, 62, sx=1.25, sy=.34, rough=.16, detail=2, seed=3, flat=True), 'land')
    for i in range(6):
        a, d = i / 6 * math.tau + .3, 36 + rng.random() * 20
        tree.add(lump(x + math.cos(a) * d, 21 + rng.random() * 5, z + math.sin(a) * d * .8, 10 + rng.random() * 5,
                      sy=.65, rough=.3, seed=10 + i), 'grass')
    # The trunk, flared at its roots and twisting a little; five roots spread over the plateau.
    tree.add(tube([[x, 12, z], [x + 1, 34, z - 1], [x + 3, 60, z - 2], [x + 2, 80, z - 1]], [12, 8.5, 7, 6], 8), 'bark')
    for i in range(5):
        a = i / 5 * math.tau + .6
        tree.add(tube([[x, 26, z], [x + math.cos(a) * 13, 17, z + math.sin(a) * 13],
                       [x + math.cos(a) * 22, 12, z + math.sin(a) * 22]], [5.5, 3.6, 1.6], 5), 'bark')
    # Great limbs out and up from the trunk's top, each forking once; the crown's clumps sit on their ends.
    ends = []
    for i in range(7):
        a = i / 7 * math.tau + rng.random() * .5
        out, y0 = 26 + rng.random() * 12, 70 + rng.random() * 14
        mid = [x + math.cos(a) * out * .45, y0 + 12, z + math.sin(a) * out * .45]
        end = [x + math.cos(a) * out, y0 + 22 + rng.random() * 8, z + math.sin(a) * out]
        tree.add(tube([[x + 2, y0, z - 1], mid, end], [3.6, 2.4, 1.2], 5), 'bark')
        b = a + (rng.random() - .5) * 1.6
        twig = [mid[0] + math.cos(b) * 14, mid[1] + 14, mid[2] + math.sin(b) * 14]
        tree.add(tube([mid, twig], [1.8, .8], 4), 'bark')
        ends += [end, twig]
    # The crown: broad clumps over the limbs' ends and one over the middle, an umbrella one believes from afar.
    for i, (ex, ey, ez) in enumerate(ends):
        r = 11 + rng.random() * 5
        crown.add(lump(ex, ey + 3, ez, r, sx=1.25, sy=.62, sz=1.25, rough=.28, seed=40 + i), 'crown')
    crown.add(lump(x + 2, 106, z - 1, 20, sx=1.3, sy=.55, sz=1.3, rough=.22, seed=60), 'crown')
    t, c = tree.finish(), crown.finish()
    for o in (t, c):
        sized(o, TREE, TREE_K)


# ---------------------------------------------------------------- the mountain with the hole
MOUNTAIN, MOUNTAIN_K, FACE = (156, -225), .58, 2.36


def mountain():
    x, z = MOUNTAIN
    m = Part('Mountain')
    cos, sin = math.cos(FACE), math.sin(FACE)
    across = lambda d, y, f=0: (x - sin * d + cos * f, y, z + cos * d + sin * f)
    # Two peaks apart, their shoulders, and between them the ring of the hole under a heavy arch: the sky shows
    # through it from the tower, the path and the Hearth.
    m.add(lump(*across(-54, 26), 40, sy=1.7, rough=.18, detail=2, seed=21, flat=True), 'rock')
    m.add(lump(*across(50, 22), 36, sy=1.45, rough=.2, detail=2, seed=22, flat=True), 'rock')
    m.add(lump(*across(-96, 8), 30, sy=.8, rough=.25, seed=23, flat=True), 'dark')
    m.add(lump(*across(92, 6), 28, sy=.75, rough=.25, seed=24, flat=True), 'dark')
    m.add(lump(*across(0, 8), 26, sx=1.6, sy=.5, sz=1.2, rough=.2, seed=26, flat=True), 'dark')
    m.add(lump(*across(-2, 88), 24, sx=1.9, sy=.55, sz=1.0, rough=.2, seed=25), 'rock')
    for side, seed in ((-1, 27), (1, 28)):
        m.add(lump(*across(-2 + side * 27, 52), 14, sx=.9, sy=1.9, sz=.9, rough=.2, seed=seed), 'rock')
    rx, _, rz = across(-2, 0, 4)
    m.add(ring(rx, 62, rz, 21, 8, FACE, segments=18, sides=7), 'rock')
    sized(m.finish(), MOUNTAIN, MOUNTAIN_K)


# ---------------------------------------------------------------- the temple on its peak
PEAK, PEAK_K = (0, -630), .5


def temple():
    x, z = PEAK
    t = Part('Temple')
    rock = Part('TempleRock')
    rock.add(lump(x, 40, z, 78, sx=1.2, sy=1.55, rough=.18, detail=2, seed=31, flat=True), 'dark')
    rock.add(lump(x - 70, 10, z + 30, 40, sy=.9, rough=.22, seed=32, flat=True), 'dark')
    rock.add(lump(x + 80, 8, z + 20, 44, sy=.8, rough=.22, seed=33, flat=True), 'dark')
    r = rock.finish()
    sized(r, PEAK, PEAK_K)
    top, f = 150 * PEAK_K, z + 14
    t.add(lump(x, top - 14, z + 2, 44, sx=1.35, sy=.42, rough=.16, seed=34), 'dark')
    t.add(box(x, top + 3, z, 96, 6, 44), 'stone')
    t.add(box(x, top + 17, f - 8, 40, 22, 16), 'pale')
    t.add(box(x, top + 30, f - 9, 30, 6, 14), 'pale')
    t.add(roof(x, top + 33, f - 9, 26, 6, 12), 'roof')
    for s in (-1, 1):
        t.add(box(x + s * 34, top + 12, f - 10, 30, 12, 12), 'pale')
        t.add(box(x + s * 34, top + 19, f - 10, 31, 2, 13), 'stone')
        t.add(box(x + s * 22, top + 30, f - 14, 7, 34, 7, top=.85), 'pale')
        t.add(spire(x + s * 22, top + 47, f - 14, 5.2, 9), 'roof')
    t.add(box(x, top + 42, f - 18, 10, 48, 10, top=.85), 'pale')
    t.add(spire(x, top + 66, f - 18, 7.5, 12), 'roof')
    # The long stair straight down the peak's face to its foot, a landing every fourth flight, its walls on both sides.
    for i in range(16):
        y, zz = top - 1 - i * 8.6 * PEAK_K, f + 6 + i * 6.4 * PEAK_K
        t.add(box(x, y, zz, 12, 3, 7 + (4 if i % 4 == 3 else 0)), 'stone')
    temple_obj = t.finish()
    # The peak's rock and the temple join into one mesh: one draw.
    bpy.ops.object.select_all(action='DESELECT')
    temple_obj.select_set(True)
    r.select_set(True)
    bpy.context.view_layer.objects.active = temple_obj
    bpy.ops.object.join()


# ---------------------------------------------------------------- the village and the wrecks
HEARTH = (0, -180, 24)


def village():
    x, z, r = HEARTH
    rng = random.Random(13)
    v = Part('Village')
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=r * .44, radius2=r * .42, depth=.6)
    for vert in bm.verts:
        vert.co = game(x + vert.co.x, 2.3 + vert.co.z, z + vert.co.y)
    v.add(bm, 'stone')
    for i in range(11):
        a, d = i / 11 * math.tau + rng.random() * .3, r * (.58 + rng.random() * .26)
        w, h, dd = 5 + rng.random() * 3, 4 + rng.random() * 2.5, 5 + rng.random() * 2.5
        hx, hz, yaw = x + math.cos(a) * d, z + math.sin(a) * d, -a + math.pi / 2
        v.add(box(hx, 2 + h / 2, hz, w, h, dd, yaw), 'stone')
        v.add(roof(hx, 2 + h, hz, w + .8, 2.6, dd + .8, yaw), 'roof')
    v.add(box(x + r * .3, 10, z - r * .55, 4.5, 16, 4.5), 'stone')
    v.add(spire(x + r * .3, 18, z - r * .55, 3.6, 5), 'roof')
    v.finish()


BAY = (0, -327)


def wrecks():
    x, z = BAY
    rng = random.Random(9)
    w = Part('Wrecks')
    for dx, dz in [(-150, 10), (-80, -20), (-20, 25), (50, -10), (120, 15), (170, -30)]:
        yaw, tilt, sx, sz = rng.random() * math.pi, (rng.random() - .5) * .5, x + dx, z + dz
        hull = bmesh.new()
        bmesh.ops.create_cone(hull, cap_ends=True, segments=6, radius1=4.5, radius2=3, depth=26)
        rot = Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(math.pi / 2 + tilt, 4, 'Y')
        for vert in hull.verts:
            p = rot @ vert.co
            vert.co = game(sx + p.x, .4 + p.z * .55, sz - p.y)
        w.add(hull, 'hull')
        for m in range(1 + int(rng.random() * 2)):
            along = (m - .5) * 9 if m else 0
            mx, mz, lean = sx + math.cos(yaw) * along, sz - math.sin(yaw) * along, (rng.random() - .5) * 8
            w.add(tube([[mx, 0, mz], [mx + lean * .5, 14, mz + lean * .3], [mx + lean, 26 + rng.random() * 6, mz + lean * .6]], [.7, .55, .35], 4), 'hull')
            w.add(tube([[mx - 5, 18, mz], [mx + 5 + lean * .5, 18 + (rng.random() - .5) * 3, mz]], [.3, .3], 3), 'hull')
    w.finish()


# ---------------------------------------------------------------- build
bpy.ops.wm.read_factory_settings(use_empty=True)
giant_tree()
mountain()
temple()
village()
wrecks()
total = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('FAR', total, 'triangles')
for o in bpy.data.objects:
    o.select_set(o.type == 'MESH')
# No normals: the faces are flat, the game makes them from the triangles (a third of the file).
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_normals=False, export_materials='NONE', export_vertex_color='ACTIVE',
                          export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
print('WROTE', OUT)
