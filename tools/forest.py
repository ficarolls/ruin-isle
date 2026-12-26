"""Builds public/forest.glb: the big forms of the forest (four-fires, isle-forest step C), each a mesh of its own at the
origin, which the forest's view places from the rules' lists (src/levels/isle/forest/land.js) with instanced meshes:

  blender -b -P tools/forest.py

Traced from the concepts 06-great-tree.png and 05-glade-rises.png: trunks as wide as houses on root buttresses that
reach out and down into the moss, bark warm brown with moss on every upward face; crowns as big closed rounded masses;
the Elder far bigger, with shelf fungus round it and a golden crown; the burning tree's twisted trunk; lamp mushrooms;
reeds. Every vertex coloured by its role (glTF COLOR_0, linear), flat-faced: the game's light does the rest.
- `Trunk0`..`Trunk2`: a giant of foot radius 1 (the view scales it by the rules' r across, a little in height),
  40 m to where its limbs go into the roof.
- `Crown0`..`Crown2`: a mass of crown about 9 m across, its middle at the origin.
- `Lump`: a plainer mass for the roof between the giants.
- `RootWall`: a root lying along x from -1 to 1, about 1.3 m high (the view stretches it to the rule's wall).
- `RootMass`: the foot of something huge behind the burning tree, radius 1 (scaled to the rule's 5 m).
- `Elder`, `ElderShelf`, `ElderCrown`: the great tree, radius 1 at its foot (scaled to 12 m), its shelves, its crown.
- `EmberTrunk`: the burning tree's trunk, its crown of flame is the view's.
- `Lamp`: a lamp mushroom, its cap the colour the view lights (`lamp`).
- `Reed`: a tuft of reeds for the shallows.
"""
import math
import random
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'forest.glb'

# Linear colours by role (concept 06: warm bark, yellow-green moss, teal shade, gold crowns of the Elder).
C = {'bark': (.40, .24, .13), 'barkDark': (.25, .14, .08), 'barkLight': (.52, .34, .19), 'moss': (.36, .52, .10),
     'mossDark': (.18, .32, .07), 'crown': (.20, .40, .12), 'crownLight': (.46, .62, .16), 'crownDark': (.07, .19, .11),
     'gold': (.80, .46, .06), 'goldLight': (1.0, .68, .16), 'fungus': (.62, .34, .12), 'gill': (.95, .62, .25),
     'lamp': (1.0, .52, .12), 'stem': (.62, .56, .42), 'reed': (.20, .30, .10), 'reedTip': (.38, .32, .12),
     'ember': (.13, .07, .04)}


def game(x, y, z):
    """Game coordinates (y up, north -z) to Blender's (z up)."""
    return Vector((x, -z, y))


class Part:
    """One mesh being built: pieces added one by one, each face coloured by `tint(face)` or one colour."""

    def __init__(self, name, smooth=False):
        self.name, self.bm, self.smooth = name, bmesh.new(), smooth
        self.color = self.bm.loops.layers.float_color.new('Col')

    def add(self, bm, tint):
        mesh = bpy.data.meshes.new('tmp')
        bm.to_mesh(mesh)
        bm.free()
        start = len(self.bm.faces)
        self.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
        self.bm.faces.ensure_lookup_table()
        for f in self.bm.faces[start:]:
            colour = tint(f) if callable(tint) else C[tint]
            for loop in f.loops:
                loop[self.color] = (*colour, 1)

    def finish(self):
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        mesh.color_attributes.active_color = mesh.color_attributes['Col']
        mesh.color_attributes.render_color_index = mesh.color_attributes.active_color_index
        # Wood is round (smooth shading: a root reads as a root, not a shard); crowns and fungus keep their facets.
        for p in mesh.polygons:
            p.use_smooth = self.smooth
        print(self.name, len(mesh.polygons), 'triangles')
        return obj


def up_of(face):
    """How much a face looks up (game y is Blender z)."""
    return face.normal.z


def mossy(rng, low=C['bark'], dark=C['barkDark'], top=.55):
    """A tint by the way a face looks, never by chance (chance made a patchwork of the bark): moss where it looks up,
    bark on the sides, the darker bark where it looks down. The game's light and grain do the rest."""
    def tint(f):
        n = up_of(f)
        if n > top:
            return C['moss']
        if n > top - .2:
            return tuple(a + (b - a) * .5 for a, b in zip(low, C['moss']))
        return dark if n < -.35 else low
    return tint


def tube(points, radii, sides=8, rng=None, wobble=0.0, cap=True):
    """A tapered tube along game points [x, y, z], each ring pushed in and out a little (bark, not a pipe)."""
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
            t = k / sides * math.tau + i * .37
            r = radii[i] * (1 + ((rng.random() - .5) * 2 * wobble if rng else 0))
            q = Vector(p) + side * math.cos(t) * r + up * math.sin(t) * r
            ring.append(bm.verts.new(game(*q)))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((r0[k], r0[(k + 1) % sides], r1[(k + 1) % sides], r1[k]))
    if cap:
        bm.faces.new(rings[-1])
    return bm


def lump(x, y, z, r, sx=1, sy=1, sz=1, rough=.2, detail=1, seed=1):
    """A rounded mass: an icosphere pushed in and out a little, flattened below, stretched."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=r)
    rng = random.Random(seed)
    for v in bm.verts:
        k = 1 + (rng.random() - .5) * 2 * rough
        p = v.co * k
        up = p.z * sy
        if up < 0:
            up *= .45
        v.co = game(x + p.x * sx, y + up, z + p.y * sz)
    return bm


def buttress(angle, reach, high, width, rng):
    """One root buttress: a plate from high on the trunk out and down into the ground, bending as it goes."""
    c, s = math.cos(angle), math.sin(angle)
    pts, rad = [], []
    for i in range(6):
        t = i / 5
        out = .55 + (reach - .55) * t ** .8
        y = high * (1 - t) ** 1.6 - .25 * t
        bend = math.sin(t * 2.6) * .35
        pts.append([c * out - s * bend, y, s * out + c * bend])
        rad.append(width * (1 - .55 * t))
    return tube(pts, rad, sides=8, rng=rng, wobble=.05)


def trunk(name, seed):
    """A giant of foot radius 1: a trunk tapering up 40 m, five buttresses, three limbs going up into the roof."""
    rng, part = random.Random(seed), Part(name, smooth=True)
    lean = [(rng.random() - .5) * 1.2, (rng.random() - .5) * 1.2]
    pts, rad = [], []
    for i in range(9):
        t = i / 8
        y = 40 * t
        pts.append([lean[0] * t * t + math.sin(t * 5 + seed) * .25, y, lean[1] * t * t + math.cos(t * 4 + seed) * .25])
        rad.append(1.0 - .32 * t ** .7)
    part.add(tube(pts, rad, sides=14, rng=rng, wobble=.04), mossy(rng, top=.6))
    n = 5 + rng.randint(0, 1)
    for k in range(n):
        a = k / n * math.tau + rng.random() * .5
        part.add(buttress(a, 1.8 + rng.random() * .5, 3.6 + rng.random() * 1.6, .3 + rng.random() * .08, rng), mossy(rng, top=.35))
    top = pts[-1]
    for k in range(3):
        a = k / 3 * math.tau + rng.random()
        far = 4 + rng.random() * 3
        part.add(tube([top, [top[0] + math.cos(a) * far * .5, top[1] + 4, top[2] + math.sin(a) * far * .5],
                       [top[0] + math.cos(a) * far, top[1] + 8, top[2] + math.sin(a) * far]], [.55, .38, .2], sides=6, rng=rng), mossy(rng))
    return part.finish()


def crown(name, seed, r=9.0, n=6, tones=('crown', 'crownLight', 'crownDark')):
    """A big closed mass of crown: n rounded lumps, lit tops lighter, undersides dark."""
    rng, part = random.Random(seed), Part(name)
    def tint(f):
        u = up_of(f)
        return C[tones[1]] if u > .45 else C[tones[2]] if u < -.25 else C[tones[0]]
    part.add(lump(0, 0, 0, r * .55, 1.1, .7, 1.1, .16, 2, seed), tint)
    for k in range(n):
        a = k / n * math.tau + rng.random() * .6
        d = r * (.42 + rng.random() * .2)
        part.add(lump(math.cos(a) * d, (rng.random() - .3) * r * .25, math.sin(a) * d, r * (.3 + rng.random() * .12), 1, .72, 1, .18, 1, seed * 10 + k), tint)
    return part.finish()


def root_wall():
    """A root lying along x from -1 to 1: a long hump that rises out of the ground and sinks back, moss on top."""
    rng, part = random.Random(7), Part('RootWall', smooth=True)
    pts = [[-1.05, -.4, 0], [-.7, .55, .08], [-.25, .95, -.05], [.25, 1.0, .06], [.7, .6, -.05], [1.05, -.4, 0]]
    part.add(tube(pts, [.35, .5, .58, .58, .5, .35], sides=7, rng=rng, wobble=.08), mossy(rng, top=.4))
    return part.finish()


def root_mass():
    """The foot of something huge (radius 1, the view scales it to 5 m): a wide trunk stump going up into the roof and
    eight great buttresses."""
    rng, part = random.Random(11), Part('RootMass', smooth=True)
    part.add(tube([[0, 0, 0], [.1, 10, .05], [.2, 26, 0], [.25, 46, .1]], [1, .85, .78, .7], sides=12, rng=rng, wobble=.05), mossy(rng, top=.6))
    for k in range(8):
        part.add(buttress(k / 8 * math.tau + rng.random() * .3, 2.4, 5, .45, rng), mossy(rng, top=.35))
    return part.finish()


def elder():
    """The great tree (radius 1 at its foot, scaled to 12 m): a trunk going up past the roof, buttresses like walls."""
    rng, part = random.Random(21), Part('Elder', smooth=True)
    pts = [[0, 0, 0], [.05, 6, .02], [.1, 18, -.05], [.05, 32, .05], [0, 46, 0], [-.05, 58, .05]]
    part.add(tube(pts, [1, .86, .76, .7, .62, .5], sides=16, rng=rng, wobble=.04), mossy(rng, low=C['barkLight'], top=.6))
    for k in range(9):
        part.add(buttress(k / 9 * math.tau + rng.random() * .25, 1.9, 2.6, .28, rng), mossy(rng, top=.35))
    for k in range(5):
        a = k / 5 * math.tau + rng.random()
        part.add(tube([[0, 52, 0], [math.cos(a) * .9, 60, math.sin(a) * .9], [math.cos(a) * 1.8, 66, math.sin(a) * 1.8]], [.3, .2, .1], sides=8, rng=rng), mossy(rng))
    return part.finish()


def elder_shelf():
    """A shelf of fungus on the Elder's side, about 6 m across, flat on top, gills below that glow a little."""
    part = Part('ElderShelf')
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=3.2, radius2=2.6, depth=.7)
    for v in bm.verts:
        v.co.y *= .7
    def tint(f):
        return C['fungus'] if up_of(f) > 0 else C['gill']
    part.add(bm, tint)
    return part.finish()


def lamp():
    """A lamp mushroom (about 1.2 m): a pale stem, a wide cap that the game lights from inside."""
    part = Part('Lamp')
    part.add(tube([[0, 0, 0], [.04, .55, 0], [0, .95, .03]], [.14, .11, .1], sides=6), 'stem')
    cap = lump(0, .95, 0, .5, 1.05, .45, 1.05, .08, 1, 3)
    part.add(cap, lambda f: C['lamp'] if up_of(f) > -.2 else C['gill'])
    return part.finish()


def reed():
    """A tuft of nine reeds, about 1.4 m."""
    rng, part = random.Random(5), Part('Reed')
    for k in range(9):
        a, d = rng.random() * math.tau, rng.random() * .35
        x, z = math.cos(a) * d, math.sin(a) * d
        h = .9 + rng.random() * .6
        part.add(tube([[x, 0, z], [x * 1.3, h * .6, z * 1.3], [x * 1.6, h, z * 1.6]], [.035, .025, .01], sides=3, cap=False), lambda f: C['reed'])
    return part.finish()


def ember_trunk():
    """The burning tree's trunk: twisted, dark with heat, three short limbs that hold its flame."""
    rng, part = random.Random(31), Part('EmberTrunk', smooth=True)
    pts = [[math.sin(i * .9) * .35, i * 1.1, math.cos(i * .7) * .3] for i in range(8)]
    part.add(tube(pts, [.95 - i * .07 for i in range(8)], sides=9, rng=rng, wobble=.08), lambda f: C['ember'] if rng.random() < .7 else C['barkDark'])
    for k in range(4):
        part.add(buttress(k / 4 * math.tau + .3, 1.8, 2.2, .3, rng), lambda f: C['ember'])
    return part.finish()


# ---------------------------------------------------------------- build
bpy.ops.wm.read_factory_settings(use_empty=True)
for i in range(3):
    trunk(f'Trunk{i}', 101 + i * 17)
    crown(f'Crown{i}', 201 + i * 13)
crown('Lump', 301, r=11, n=3)
root_wall()
root_mass()
elder()
elder_shelf()
crown('ElderCrown', 401, r=28, n=9, tones=('gold', 'goldLight', 'fungus'))
ember_trunk()
lamp()
reed()
total = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('FOREST', total, 'triangles')
for o in bpy.data.objects:
    o.select_set(o.type == 'MESH')
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_normals=True, export_materials='NONE', export_vertex_color='ACTIVE',
                          export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
print('WROTE', OUT)
