"""Builds public/far.glb: the isle's horizon, the places one sees from afar before one goes there.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/far.py

Few large forms with strong outlines, as map.png, 02-meadow.png and world-A.png draw them, at their places on the isle
(the game's coordinates, so a view adds them as they are), every vertex coloured by its role (the plain picture's
`_tint`, glTF COLOR_0):
- `Tree` and `TreeCrown`: the giant tree of the forest on its plateau, its crown many round clouds in three storeys;
  the crown is its own mesh, ash grey now, so its colour can turn gold when the forest's fire is lit.
- `Mountain`: one mountain, broad foot and jagged double top, the round hole cut through its upper body, facing
  south-west to the meadow.
- `Temple`: the temple of world-A.png on its peak: one broad front with one great pointed arch, two lower halls, three
  slim towers of different heights, the long stair one bright stripe down the rock.
- `Village`: the Hearth's village round its square, grey and unlit.
- `Wrecks`: hulls sunk aslant in the bay, masts and yards out of the water.
At most 4 000 triangles in all, 150 KB; rock round where it is round, flat only on cuts.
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
        # One colour per point (each piece is one colour): the file need not split a vertex at every face.
        bpy.context.view_layer.objects.active = obj
        bpy.ops.geometry.color_attribute_convert(domain='POINT', data_type='FLOAT_COLOR')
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


def smooth(obj, angle=40):
    """Round where the form is round, hard only where it is cut."""
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))


def paint(obj, tint):
    """One colour over a mesh that lost its own (a remesh, a boolean)."""
    mesh = obj.data
    for name in [a.name for a in mesh.color_attributes]:
        mesh.color_attributes.remove(mesh.color_attributes[name])
    col = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for d in col.data:
        d.color = (*C[tint], 1)
    mesh.color_attributes.active_color = col
    mesh.color_attributes.render_color_index = mesh.color_attributes.active_color_index


def modify(obj, kind, **settings):
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new(kind, kind)
    for k, v in settings.items():
        setattr(mod, k, v)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def count(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


# ---------------------------------------------------------------- the giant tree
TREE, TREE_K = (-135, -245), .83


def giant_tree():
    """A trunk that swells to its roots, six great limbs, a crown of many round clouds in three storeys with bare
    gaps between them, higher than wide, standing over everything."""
    x, z = TREE
    rng = random.Random(77)
    tree, crown = Part('Tree'), Part('TreeCrown')
    tree.add(lump(x, 4, z, 62, sx=1.25, sy=.34, rough=.16, detail=2, seed=3, flat=True), 'land')
    for i in range(5):
        a, d = i / 5 * math.tau + .3, 38 + rng.random() * 18
        tree.add(lump(x + math.cos(a) * d, 21 + rng.random() * 5, z + math.sin(a) * d * .8, 10 + rng.random() * 4,
                      sy=.65, rough=.3, seed=10 + i), 'grass')
    tree.add(tube([[x, 12, z], [x + 1, 30, z - 1], [x + 2, 52, z - 2], [x + 2, 76, z - 1], [x + 1, 96, z]],
                  [15, 9, 7, 6, 4.5], 8), 'bark')
    for i in range(6):
        a = i / 6 * math.tau + .6
        tree.add(tube([[x, 24, z], [x + math.cos(a) * 15, 15, z + math.sin(a) * 15],
                       [x + math.cos(a) * 25, 11, z + math.sin(a) * 25]], [6, 3.8, 1.6], 5), 'bark')
    # Six great limbs from 62 to 80 m, out and up; the clouds of the crown sit on them in three storeys.
    clouds = []
    for i in range(6):
        a = i / 6 * math.tau + rng.random() * .4
        y0, out = 62 + i % 3 * 7, 20 + rng.random() * 6
        end = [x + math.cos(a) * out, y0 + 30, z + math.sin(a) * out]
        tree.add(tube([[x + 1, y0, z - 1], [x + math.cos(a) * out * .5, y0 + 14, z + math.sin(a) * out * .5], end],
                      [3.6, 2.4, 1.1], 5), 'bark')
        clouds.append((end, 12))
    for i in range(5):                                     # the middle storey
        a = i / 5 * math.tau + .3
        clouds.append(([x + math.cos(a) * 14, 118 + rng.random() * 4, z + math.sin(a) * 14], 11.5))
    for i in range(3):                                     # the top storey and the crown's head
        a = i / 3 * math.tau + .9
        clouds.append(([x + math.cos(a) * 7, 136 + rng.random() * 3, z + math.sin(a) * 7], 10))
    clouds.append(([x + 1, 150, z], 9))
    for i, ((cx, cy, cz), r) in enumerate(clouds):
        crown.add(lump(cx, cy, cz, r, sx=1.05, sy=.82, sz=1.05, rough=.12, detail=2, seed=40 + i), 'crown')
    t, c = tree.finish(), crown.finish()
    for o in (t, c):
        sized(o, TREE, TREE_K)
    smooth(c, 50)
    smooth(t, 35)


# ---------------------------------------------------------------- the mountain with the hole
MOUNTAIN, MOUNTAIN_K, FACE = (156, -225), .58, 2.36
HOLE = (-2, 64, 26.5)                                      # across, height, radius (before MOUNTAIN_K): a full moon of sky


def mountain():
    """One mountain: a broad foot, a jagged double top, about 1.6 times as wide as high, and the round hole cut
    through its upper body, its rim thicker below; the dim crystals stand in it at its foot."""
    x, z = MOUNTAIN
    m = Part('Mountain')
    cos, sin = math.cos(FACE), math.sin(FACE)
    across = lambda d, y, f=0: (x - sin * d + cos * f, y, z + cos * d + sin * f)
    m.add(lump(*across(0, 8), 80, sx=1.15, sy=.62, sz=.75, rough=.12, detail=3, seed=20, flat=True), 'rock')
    m.add(lump(*across(-26, 44), 44, sx=.9, sy=1.15, sz=.7, rough=.16, detail=2, seed=21), 'rock')
    m.add(lump(*across(30, 40), 40, sx=.9, sy=1.1, sz=.7, rough=.16, detail=2, seed=22), 'rock')
    m.add(lump(*across(-2, 98), 30, sx=1.75, sy=.62, sz=.75, rough=.16, detail=2, seed=27), 'rock')     # the brow over the hole
    m.add(lump(*across(-44, 98), 24, sx=1.1, sy=1.0, sz=.75, rough=.24, seed=23), 'rock')                # the double top
    m.add(lump(*across(38, 92), 21, sx=1.1, sy=.95, sz=.75, rough=.24, seed=24), 'rock')
    m.add(lump(*across(-90, 4), 34, sy=.55, sz=.8, rough=.2, seed=25, flat=True), 'dark')
    m.add(lump(*across(92, 3), 30, sy=.5, sz=.8, rough=.2, seed=26, flat=True), 'dark')
    obj = m.finish()
    modify(obj, 'REMESH', mode='VOXEL', voxel_size=3.2)
    # The hole: a ragged round bore through the upper body, along the way the mountain looks (to the meadow).
    d, hy, hr = HOLE
    hx, _, hz = across(d, 0)
    bore = bmesh.new()
    rng = random.Random(5)
    sides = 22
    rings = []
    for f in (-60, 60):
        rings.append([bore.verts.new(game(hx + cos * f + (-sin) * math.cos(t) * hr * (1 + (rng.random() - .5) * .07),
                                          hy + math.sin(t) * hr * (1 + (rng.random() - .5) * .07),
                                          hz + sin * f + cos * math.cos(t) * hr * (1 + (rng.random() - .5) * .07)))
                      for t in (k / sides * math.tau for k in range(sides))])
    for k in range(sides):
        bore.faces.new((rings[0][k], rings[0][(k + 1) % sides], rings[1][(k + 1) % sides], rings[1][k]))
    bore.faces.new(rings[0][::-1])
    bore.faces.new(rings[1])
    bmesh.ops.recalc_face_normals(bore, faces=bore.faces)
    mesh = bpy.data.meshes.new('Bore')
    bore.to_mesh(mesh)
    bore.free()
    cut = bpy.data.objects.new('Bore', mesh)
    bpy.context.scene.collection.objects.link(cut)
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new('Hole', 'BOOLEAN')
    mod.operation, mod.object, mod.solver = 'DIFFERENCE', cut, 'MANIFOLD'
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cut)
    modify(obj, 'DECIMATE', ratio=min(1, 950 / max(1, count(obj))), use_collapse_triangulate=True)
    paint(obj, 'rock')
    sized(obj, MOUNTAIN, MOUNTAIN_K)
    smooth(obj, 45)
    print('Mountain', count(obj), 'triangles after the hole')


# ---------------------------------------------------------------- the temple on its peak
PEAK, PEAK_K = (0, -630), .5


def temple():
    """Fewer, larger things: one broad front with one great pointed arch, two lower halls set back beside it, three
    slim towers of clearly different heights behind, and the long stair one bright stripe down the rock."""
    x, z = PEAK
    rock = Part('TempleRock')
    rock.add(lump(x, 40, z, 78, sx=1.2, sy=1.55, rough=.16, detail=2, seed=31, flat=True), 'dark')
    rock.add(lump(x - 70, 10, z + 30, 40, sy=.9, rough=.2, seed=32, flat=True), 'dark')
    rock.add(lump(x + 80, 8, z + 20, 44, sy=.8, rough=.2, seed=33, flat=True), 'dark')
    r = rock.finish()
    sized(r, PEAK, PEAK_K)
    smooth(r, 40)
    t = Part('Temple')
    top, f = 150 * PEAK_K, z + 14
    t.add(lump(x, top - 12, z + 2, 40, sx=1.3, sy=.4, rough=.14, seed=34), 'dark')
    t.add(box(x, top + 2, z - 2, 84, 4, 40), 'stone')
    t.add(box(x, top + 18, f - 6, 36, 28, 14), 'pale')                    # the broad front
    t.add(roof(x, top + 32, f - 6, 36, 7, 14), 'roof')
    for s in (-1, 1):
        t.add(box(x + s * 30, top + 11, f - 14, 22, 14, 12), 'pale')      # the halls, lower and set back
        t.add(roof(x + s * 30, top + 18, f - 14, 22, 4, 12), 'roof')
    for tx, h in ((-10, 58), (3, 82), (15, 46)):                          # three slim towers behind
        t.add(box(x + tx, top + 4 + h / 2, f - 22, 6, h, 6, top=.8), 'pale')
        t.add(spire(x + tx, top + 4 + h, f - 22, 4, 11), 'roof')
    # The great pointed arch on the front: a dark door of one piece, proud of the face.
    arch = bmesh.new()
    w, h0, h1, zf = 6, top + 4, top + 26, f + 1.1
    pts = [(-w, h0), (w, h0), (w, h1 - 8), (w * .55, h1 - 2.5), (0, h1), (-w * .55, h1 - 2.5), (-w, h1 - 8)]
    arch.faces.new([arch.verts.new(game(x + px, py, zf)) for px, py in pts])
    t.add(arch, 'hole')
    # The long stair: one bright stripe straight down the peak's face to the clouds.
    stair = bmesh.new()
    p0, p1 = (top + 2, f + 2), (14, f + 2 + 150 * PEAK_K * 1.05)
    quad = [game(x - 5, p0[0], p0[1]), game(x + 5, p0[0], p0[1]), game(x + 7, p1[0], p1[1]), game(x - 7, p1[0], p1[1])]
    stair.faces.new([stair.verts.new(q) for q in quad])
    t.add(stair, 'pale')
    temple_obj = t.finish()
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
            w.add(tube([[mx, 0, mz], [mx + lean * .5, 14, mz + lean * .3], [mx + lean, 26 + rng.random() * 6, mz + lean * .6]], [.7, .55, .35], 3), 'hull')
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
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_normals=True, export_materials='NONE', export_vertex_color='ACTIVE',
                          export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
print('WROTE', OUT)
