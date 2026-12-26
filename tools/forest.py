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
from mathutils import Vector, interpolate
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'forest.glb'
# The foot of a giant: arched roots sculpted once (Tripo, from our own brief), cut flat, centred, its trunk radius 1 and
# its roots drawn in to about 2.5; vertex grey carries the bark's grain (1 is its mean). forest.py dresses it.
FOOT = ROOT / 'tools' / 'forest-foot.glb'
FOOT_TOP = 3.9

# Linear colours by role (concept 06: warm bark, yellow-green moss, teal shade, gold crowns of the Elder).
C = {'bark': (.40, .24, .13), 'barkDark': (.25, .14, .08), 'barkLight': (.52, .34, .19), 'moss': (.36, .52, .10),
     'mossDark': (.18, .32, .07), 'crown': (.62, .44, .05), 'crownLight': (1.0, .70, .14), 'crownDark': (.10, .20, .12),
     'gold': (.80, .46, .06), 'goldLight': (1.0, .68, .16), 'fungus': (.62, .34, .12), 'gill': (.95, .62, .25),
     'lamp': (1.0, .52, .12), 'stem': (.62, .56, .42), 'reed': (.20, .30, .10), 'reedTip': (.38, .32, .12),
     'ember': (.13, .07, .04), 'leaf': (.12, .36, .06), 'leafLight': (.34, .58, .10)}


def game(x, y, z):
    """Game coordinates (y up, north -z) to Blender's (z up)."""
    return Vector((x, -z, y))


class Part:
    """One mesh being built: pieces added one by one, each face coloured by `tint(face)` or one colour."""

    def __init__(self, name, smooth=False, orient=True):
        self.name, self.bm, self.smooth, self.orient = name, bmesh.new(), smooth, orient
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
        # Every closed piece faces out (game() turns the axes, so a piece built in game coordinates came inside out,
        # and the picture's one-sided faces showed their insides). Two-sided sheets keep their own sides.
        if self.orient:
            bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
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
        # Corners that carry a sculpt's normal ('Nrm', from foot()) keep it; the rest keep their own smooth normal.
        if 'Nrm' in mesh.attributes:
            given = mesh.attributes['Nrm'].data
            own = [Vector(n.vector) for n in mesh.corner_normals]
            mesh.normals_split_custom_set([Vector(given[i].color[:3]) if given[i].color[3] > .5 else own[i] for i in range(len(own))])
            mesh.attributes.remove(mesh.attributes['Nrm'])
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


_foot = None


def foot_mesh():
    """The foot as imported once: a Blender mesh whose corners carry the grain in 'Col'."""
    global _foot
    if _foot is None:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(FOOT))
        new = set(bpy.data.objects) - before
        _foot = [o for o in new if o.type == 'MESH'][0].data.copy()
        for o in new:
            bpy.data.objects.remove(o, do_unlink=True)
    return _foot


def foot(part, faces, top=FOOT_TOP, moss=.55, low=C['bark'], dark=C['barkDark'], turn=0.0, squash=1.0):
    """The foot dressed: cut at `top`, turned, decimated to about `faces`, its corners given the fine sculpt's smooth
    normals (a light mesh that shades round), coloured per corner by its grain and the way it looks (moss thick on what
    looks up, the bark's grain on the sides, darker below)."""
    c, si = math.cos(turn), math.sin(turn)
    def shaped(mesh):
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, top), plane_no=(0, 0, 1), clear_outer=True)
        for v in bm.verts:
            x, y = v.co.x, v.co.y
            v.co.x, v.co.y, v.co.z = x * c - y * si, x * si + y * c, v.co.z * squash
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.normal_update()
        return bm
    fine = shaped(foot_mesh())
    fine.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(fine)
    mesh = bpy.data.meshes.new('footwork')
    fine.to_mesh(mesh)
    obj = bpy.data.objects.new('footwork', mesh)
    bpy.context.scene.collection.objects.link(obj)
    if faces < len(mesh.polygons):
        mod = obj.modifiers.new('d', 'DECIMATE')
        mod.ratio = faces / len(mesh.polygons)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier='d')
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    layers = list(bm.loops.layers.float_color.values()) or list(bm.loops.layers.color.values())
    src = layers[0] if layers else None
    grain = bm.loops.layers.float_color.get('Col') or bm.loops.layers.float_color.new('Col')
    nrm = bm.loops.layers.float_color.get('Nrm') or bm.loops.layers.float_color.new('Nrm')
    for f in bm.faces:
        for loop in f.loops:
            # The fine sculpt's normal under this corner: its vertex normals blended over the nearest fine face.
            at, _, i, _ = tree.find_nearest(loop.vert.co)
            n = Vector((0, 0, 0))
            if i is not None:
                ff = fine.faces[i]
                w = interpolate.poly_3d_calc([v.co for v in ff.verts], at)
                for wk, v in zip(w, ff.verts):
                    n += v.normal * wk
            n = n.normalized() if n.length > 1e-6 else loop.vert.normal.copy()
            # The sculpt's faces are not all wound alike: turn its normal to this face's side, and where they still
            # disagree much (a thin root, a crease) keep the light mesh's own smooth normal.
            if n.dot(f.normal) < 0:
                n.negate()
            if n.dot(f.normal) < .35:
                n = loop.vert.normal.copy() if loop.vert.normal.dot(f.normal) > 0 else f.normal.copy()
            loop[nrm] = (n.x, n.y, n.z, 1)
            g = loop[src][0] if src else 1
            k = max(0.0, min(1.0, (n.z - moss + .25) / .3))
            base = dark if n.z < -.35 else low
            colour = [b * (.55 + .45 * g) * (1 - k) + m * (.8 + .2 * g) * k for b, m in zip(base, C['moss'])]
            loop[grain] = (*colour, 1)
    fine.free()
    mesh = bpy.data.meshes.new('tmp')
    bm.to_mesh(mesh)
    bm.free()
    part.bm.from_mesh(mesh)
    bpy.data.meshes.remove(mesh)


def trunk(name, seed):
    """A giant of foot radius 1: the sculpted foot of arched roots, a trunk tapering up to 40 m, limbs into the roof."""
    rng, part = random.Random(seed), Part(name, smooth=True)
    lean = [(rng.random() - .5) * 1.2, (rng.random() - .5) * 1.2]
    pts, rad = [], []
    for i in range(9):
        t = i / 8
        y = FOOT_TOP - .3 + (40 - FOOT_TOP + .3) * t
        pts.append([lean[0] * t * t + math.sin(t * 5 + seed) * .25 * t, y, lean[1] * t * t + math.cos(t * 4 + seed) * .25 * t])
        rad.append(1.02 - .34 * t ** .7)
    part.add(tube(pts, rad, sides=14, rng=rng, wobble=.03), mossy(rng, top=.6))
    foot(part, 1300, turn=seed * .7, squash=.8 + rng.random() * .35)
    top = pts[-1]
    for k in range(3):
        a = k / 3 * math.tau + rng.random()
        far = 4 + rng.random() * 3
        part.add(tube([top, [top[0] + math.cos(a) * far * .5, top[1] + 4, top[2] + math.sin(a) * far * .5],
                       [top[0] + math.cos(a) * far, top[1] + 8, top[2] + math.sin(a) * far]], [.55, .38, .2], sides=6, rng=rng), mossy(rng))
    return part.finish()


def crown(name, seed, r=9.0, n=6, tones=('crown', 'crownLight', 'crownDark')):
    """A big closed mass of crown: n rounded lumps, lit tops lighter, undersides dark."""
    rng, part = random.Random(seed), Part(name, smooth=True)
    def tint(f):
        u = up_of(f)
        return C[tones[1]] if u > .5 else C[tones[2]] if u < -.3 else C[tones[0]]
    # Few big closed cushions (06): a wide soft middle and round puffs round it, smooth; the light does the form.
    part.add(lump(0, 0, 0, r * .6, 1.15, .62, 1.15, .05, 3, seed), tint)
    for k in range(n):
        a = k / n * math.tau + rng.random() * .6
        d = r * (.5 + rng.random() * .18)
        part.add(lump(math.cos(a) * d, (rng.random() - .2) * r * .22, math.sin(a) * d, r * (.34 + rng.random() * .12), 1, .7, 1, .05, 2, seed * 10 + k), tint)
    return part.finish()


def root_wall():
    """A root lying along x from -1 to 1: a long hump that rises out of the ground and sinks back, moss on top."""
    rng, part = random.Random(7), Part('RootWall', smooth=True)
    pts = [[-1.08, -.45, 0], [-.85, .25, .05], [-.6, .7, .08], [-.3, .95, -.04], [0, 1.02, .02], [.3, .97, .06], [.6, .72, -.04],
           [.85, .28, -.05], [1.08, -.45, 0]]
    part.add(tube(pts, [.36, .46, .54, .58, .6, .58, .54, .46, .36], sides=12, rng=rng, wobble=.04), mossy(rng, top=.4))
    return part.finish()


def root_mass():
    """The foot of something huge (radius 1, the view scales it to 5 m): a wide trunk stump going up into the roof and
    eight great buttresses."""
    rng, part = random.Random(11), Part('RootMass', smooth=True)
    part.add(tube([[0, FOOT_TOP - .3, 0], [.1, 10, .05], [.2, 26, 0], [.25, 46, .1]], [1, .85, .78, .7], sides=16, rng=rng, wobble=.04), mossy(rng, top=.6))
    foot(part, 6000, turn=2.4)
    return part.finish()


def elder():
    """The great tree (radius 1 at its foot, scaled to 12 m): a trunk going up past the roof, buttresses like walls."""
    rng, part = random.Random(21), Part('Elder', smooth=True)
    pts = [[0, FOOT_TOP * .6 - .3, 0], [.05, 6, .02], [.1, 18, -.05], [.05, 32, .05], [0, 46, 0], [-.05, 58, .05]]
    part.add(tube(pts, [1, .86, .76, .7, .62, .5], sides=20, rng=rng, wobble=.03), mossy(rng, low=C['barkLight'], top=.6))
    foot(part, 7000, low=C['barkLight'], turn=.6, squash=.6)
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
    part = Part('Lamp', smooth=True)
    part.add(tube([[0, 0, 0], [.05, .5, 0], [0, .9, .03]], [.16, .12, .11], sides=8), 'stem')
    # A plump cap (06): a dome; its underside is the lamp that glows.
    cap = lump(0, .92, 0, .52, 1.1, .62, 1.1, .03, 2, 3)
    part.add(cap, lambda f: C['fungus'] if up_of(f) > .15 else C['lamp'])
    return part.finish()


def leaf_blade(bm, base, yaw, lift, length, width, rng):
    """One broad leaf (06's big near leaves): a stalk up and out, a wide blade curving over and down, a fold along its
    middle. Built as a strip of quads: 7 rows across 3 columns."""
    c, s = math.cos(yaw), math.sin(yaw)
    rows = []
    for i in range(8):
        t = i / 7
        # The midrib: up along the stalk, then out and over.
        out = length * t
        up = lift * math.sin(min(1, t * 1.6) * math.pi * .5) - length * .55 * max(0, t - .45) ** 2
        w = width * math.sin(math.pi * min(1, t * 1.05)) ** .8
        row = []
        for k in (-1, 0, 1):
            fold = .18 * w * (1 - abs(k)) if k == 0 else 0
            x, z = out, k * w
            row.append(bm.verts.new(game(base[0] + x * c - z * s, base[1] + up + fold, base[2] + x * s + z * c)))
        rows.append(row)
    front = [bm.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k])) for r0, r1 in zip(rows, rows[1:]) for k in range(2)]
    # Its back on verts of its own, or the smooth normals of the two sides would cancel.
    back = [g for g in bmesh.ops.duplicate(bm, geom=front)['geom'] if isinstance(g, bmesh.types.BMFace)]
    bmesh.ops.reverse_faces(bm, faces=back)


def leaves():
    """A clump of big leaves near the road (about 1.4 m): five broad blades, bright green, lighter at their tips."""
    rng, part = random.Random(9), Part('Leaves', smooth=True, orient=False)
    for k in range(5):
        bm = bmesh.new()
        leaf_blade(bm, (0, 0, 0), k / 5 * math.tau + rng.random() * .6, .7 + rng.random() * .5, 1.1 + rng.random() * .5, .32 + rng.random() * .1, rng)
        part.add(bm, lambda f: C['leafLight'] if f.calc_center_median().length > 1.0 else C['leaf'])
    return part.finish()


def vine():
    """A hanging vine (06): a thin strand 6 m down from its hold, swaying a little, round leaves in pairs along it,
    lighter toward its tip."""
    rng, part = random.Random(13), Part('Vine', smooth=True, orient=False)
    pts = [[math.sin(i * .9) * .12, -i * .75, math.cos(i * .7) * .1] for i in range(9)]
    part.add(tube(pts, [.05] * 9, sides=3, cap=False), lambda f: C['leaf'])
    for i in range(1, 15):
        t = i / 14
        y = -6 * t
        x, z = math.sin(t * 7.2) * .12, math.cos(t * 6.3) * .1
        for side in (-1, 1):
            a = rng.random() * math.tau
            bm = bmesh.new()
            r = .16 + .06 * math.sin(t * 3)
            dx, dz = math.cos(a) * side, math.sin(a) * side
            ring = [bm.verts.new(game(x + dx * (.05 + r * (1 + math.cos(k / 6 * math.tau))), y - r * .6 * math.sin(k / 6 * math.tau) - r * .3,
                                      z + dz * (.05 + r * (1 + math.cos(k / 6 * math.tau))))) for k in range(6)]
            front = bm.faces.new(ring)
            back = [g for g in bmesh.ops.duplicate(bm, geom=[front])['geom'] if isinstance(g, bmesh.types.BMFace)]
            bmesh.ops.reverse_faces(bm, faces=back)
            part.add(bm, 'leafLight' if t > .6 else 'leaf')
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
leaves()
vine()
reed()
total = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('FOREST', total, 'triangles')
for o in bpy.data.objects:
    o.select_set(o.type == 'MESH')
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_normals=True, export_materials='NONE', export_vertex_color='ACTIVE',
                          export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
print('WROTE', OUT)
