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
import os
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
# The same sculpt as it came, its roots not drawn in (about 7.8 across for trunk radius 1): the great root mass.
FOOT_WIDE = ROOT / 'tools' / 'forest-elder.glb'
FOOT_TOP = 3.5
# The great tree's sculpt to metres (src/view/stages/isle/forest/land.js GREAT_SCALE), and how it is turned.
GREAT_SCALE = 2.4
GREAT_TURN = 4.2
# Faces of a giant's foot (FOREST_FOOT_FACES: a proof of the look may ask for the whole sculpt).
FOOT_FACES = int(os.environ.get('FOREST_FOOT_FACES', 4000))

# Linear colours by role (concept 06: warm bark, yellow-green moss, teal shade, gold crowns of the Elder).
C = {'bark': (.36, .18, .08), 'barkDark': (.18, .09, .05), 'barkLight': (.50, .28, .12), 'moss': (.40, .58, .08),
     'mossDark': (.18, .32, .07), 'crown': (.62, .44, .05), 'crownLight': (1.0, .70, .14), 'crownDark': (.42, .20, .04),
     'gold': (.80, .46, .06), 'goldLight': (1.0, .68, .16), 'fungus': (.62, .34, .12), 'gill': (.95, .62, .25),
     'lamp': (1.0, .52, .12), 'stem': (.62, .56, .42), 'reed': (.20, .30, .10), 'reedTip': (.38, .32, .12),
     'ember': (.05, .03, .02), 'emberGlow': (1.0, .32, .04), 'stone': (.30, .27, .22), 'tuft': (.16, .32, .06), 'tuftTip': (.36, .52, .12), 'goldUnder': (.62, .30, .05), 'barkTrunk': (.30, .13, .056), 'hollow': (.025, .09, .10), 'silhouette': (.06, .16, .17), 'leaf': (.08, .26, .05), 'leafLight': (.30, .52, .10)}


def game(x, y, z):
    """Game coordinates (y up, north -z) to Blender's (z up)."""
    return Vector((x, -z, y))


class Part:
    """One mesh being built: pieces added one by one, each face coloured by `tint(face)` or one colour."""

    def __init__(self, name, smooth=False, orient=True):
        self.name, self.bm, self.smooth, self.orient = name, bmesh.new(), smooth, orient
        self.color = self.bm.loops.layers.float_color.new('Col')

    def add(self, bm, tint):
        # A corner tint (`tint.corner`) colours each corner by its vertex's smooth normal and place: soft blends, never
        # the blocks a face tint makes on smooth wood.
        if getattr(tint, 'corner', False):
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.normal_update()
            col = bm.loops.layers.float_color.get('Col') or bm.loops.layers.float_color.new('Col')
            for f in bm.faces:
                for loop in f.loops:
                    loop[col] = (*tint(loop.vert.normal, loop.vert.co), 1)
            tint = None
        mesh = bpy.data.meshes.new('tmp')
        bm.to_mesh(mesh)
        bm.free()
        start = len(self.bm.faces)
        self.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
        self.bm.faces.ensure_lookup_table()
        for f in self.bm.faces[start:] if tint is not None else []:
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
        # One set of coordinates: the bark's and the sculpt's share a layer; an empty second one is dropped.
        print(self.name, 'uv', [u.name for u in mesh.uv_layers]) if len(mesh.uv_layers) > 1 else None
        mesh.color_attributes.active_color = mesh.color_attributes['Col']
        mesh.color_attributes.render_color_index = mesh.color_attributes.active_color_index
        # Wood is round (smooth shading: a root reads as a root, not a shard); crowns and fungus keep their facets.
        for p in mesh.polygons:
            p.use_smooth = self.smooth
        # Corners that carry a sculpt's normal ('Nrm', from foot()) keep it; the rest keep their own smooth normal.
        if 'Nrm' in mesh.attributes:
            given = mesh.attributes['Nrm'].data
            own = [Vector(n.vector) for n in mesh.corner_normals]
            # A sculpt's corner is marked by alpha .25 (an unset corner reads white): the others keep their own normal.
            # The faces were turned to face out after the normals were given: a given normal follows its face's side.
            side = [0.0] * len(own)
            for p in mesh.polygons:
                for li in p.loop_indices:
                    side[li] = p.normal
            def given_or_own(i):
                if abs(given[i].color[3] - .25) >= .01:
                    return own[i]
                n = Vector(given[i].color[:3])
                return -n if n.dot(side[i]) < 0 else n
            mesh.normals_split_custom_set([given_or_own(i) for i in range(len(own))])
            mesh.attributes.remove(mesh.attributes['Nrm'])
        print(self.name, len(mesh.polygons), 'triangles')
        return obj


def up_of(face):
    """How much a face looks up (game y is Blender z)."""
    return face.normal.z


def blend(a, b, k):
    k = max(0.0, min(1.0, k))
    return tuple(x + (y - x) * k for x, y in zip(a, b))


def mossy(rng, low=C['bark'], dark=C['barkDark'], top=.55):
    """Bark by the way a corner looks: darker where it looks down. Moss is the wood look's (by up-facing, soft)."""
    def tint(n, at):
        return blend(low, dark, (-n.z - .2) / .4)
    tint.corner = True
    return tint


def bark_uv(bm, rings, points, sides, radii):
    """The faces between rings, with bark coordinates: u round the tube (as many turns of grain as it is wide), v up
    it in metres / 4 plus 2 (v over 1.5 tells the wood look to draw bark grain, not the sculpt's picture)."""
    uv = bm.loops.layers.uv.get('UVMap') or bm.loops.layers.uv.new('UVMap')
    turns = max(1, round(max(radii) * 2))
    length = [0.0]
    for a, b in zip(points, points[1:]):
        length.append(length[-1] + (Vector(b) - Vector(a)).length)
    for i, (r0, r1) in enumerate(zip(rings, rings[1:])):
        for k in range(sides):
            f = bm.faces.new((r0[k], r0[(k + 1) % sides], r1[(k + 1) % sides], r1[k]))
            for loop, (du, dv) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
                loop[uv].uv = ((k + du) / sides * turns, 2 + length[i + dv] / 4)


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
    bark_uv(bm, rings, points, sides, radii)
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


_feet = {}


def foot_mesh(path=FOOT):
    """A foot as imported once: a Blender mesh whose corners carry the grain in 'Col'."""
    if path not in _feet:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(path))
        new = set(bpy.data.objects) - before
        mesh = [o for o in new if o.type == 'MESH'][0].data.copy()
        # glTF splits a mesh at its UV seams: weld it again (the seams stay as UVs only), or thinning opens them into
        # slivers and its cut ring falls apart.
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(mesh)
        bm.free()
        _feet[path] = mesh
        for o in new:
            bpy.data.objects.remove(o, do_unlink=True)
    return _feet[path]


HOLLOW_RAYS = [Vector((0, 0, 0))] + [Vector((math.cos(a) * .7, math.sin(a) * .7, .5)) for a in (0, 2.1, 4.2)]


def foot(part, faces, top=FOOT_TOP, moss=.55, low=C['bark'], dark=C['barkDark'], turn=0.0, squash=1.0, path=FOOT, hollows=False, fence=None, grow=None):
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
            x, y = x * c - y * si, x * si + y * c
            # `fence(x, y)`: how far from the axis the roots may reach that way; beyond 1 they are drawn in softly.
            r = math.hypot(x, y)
            if fence and r > 1:
                lim = fence(x, y)
                k = (1 + (lim - 1) * math.tanh((r - 1) / (lim - 1))) / r if lim > 1.01 else 1 / r
                x, y = x * k, y * k
            v.co.x, v.co.y, v.co.z = x, y, v.co.z * squash
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.normal_update()
        return bm
    fine = shaped(foot_mesh(path))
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
            loop[nrm] = (n.x, n.y, n.z, .25)
            g = loop[src][0] if src else 1
            shut = 0.0
            if hollows:
                # How shut in this corner is: of rays up and out round its normal, how many meet the sculpt soon.
                for d in HOLLOW_RAYS:
                    ray = (n + d).normalized()
                    hit = tree.ray_cast(loop.vert.co + ray * .05, ray, .9)
                    shut += hit[0] is not None
                shut /= len(HOLLOW_RAYS)
            colour = [c + (h - c) * min(.85, max(0.0, shut - .5) * 1.7) for c, h in zip((1.0, 1.0, 1.0), C['hollow'])]
            loop[grain] = (*colour, 1)
    fine.free()
    if fence:
        # The root mass's roots for the rules (levels/isle/forest/land.js ROOT_MASS_ROOTS), measured as drawn.
        print('GREAT_ROOTS', measure_roots(bm, GREAT_SCALE))
    if grow:
        grow_trunk(bm, grow)
    mesh = bpy.data.meshes.new('tmp')
    bm.to_mesh(mesh)
    bm.free()
    part.bm.from_mesh(mesh)
    bpy.data.meshes.remove(mesh)


def grow_trunk(bm, rings):
    """One tree, one body: the sculpt's own top ring drawn on upward, ring by ring ((height, x, y, radius, turn) in
    Blender's frame: centre, mean radius, twist), its cross-section kept, so the trunk has no lip and no joint. The new
    faces get bark coordinates (u round, v = 2 + height / 4) and the bark's colour."""
    edges = [e for e in bm.edges if e.is_boundary and min(v.co.z for v in e.verts) > max(v.co.z for v in bm.verts) - .35]
    # Only the longest loop of the cut: the trunk's own ring (a sliver's or a hollow's small loops stay as they are).
    loops, left = [], set(edges)
    while left:
        start = left.pop()
        group, todo = {start}, [start]
        while todo:
            e = todo.pop()
            for v in e.verts:
                for f in v.link_edges:
                    if f in left:
                        left.discard(f)
                        group.add(f)
                        todo.append(f)
        loops.append(group)
    edges = list(max(loops, key=len))
    ring = list({v for e in edges for v in e.verts})
    cx = sum(v.co.x for v in ring) / len(ring)
    cy = sum(v.co.y for v in ring) / len(ring)
    r0 = sum(math.hypot(v.co.x - cx, v.co.y - cy) for v in ring) / len(ring)
    prev = (cx, cy, r0)
    made = []
    uv = bm.loops.layers.uv.get('UVMap') or bm.loops.layers.uv.new('UVMap')
    col = bm.loops.layers.float_color.get('Col') or bm.loops.layers.float_color.new('Col')
    nrm = bm.loops.layers.float_color.get('Nrm')
    for z, x, y, r, turn in rings:
        out = bmesh.ops.extrude_edge_only(bm, edges=edges)['geom']
        verts = [g for g in out if isinstance(g, bmesh.types.BMVert)]
        edges = [g for g in out if isinstance(g, bmesh.types.BMEdge) and all(v in verts for v in g.verts)]
        made += [g for g in out if isinstance(g, bmesh.types.BMFace)]
        px, py, pr = prev
        c, s_ = math.cos(turn), math.sin(turn)
        for v in verts:
            dx, dy = (v.co.x - px) * r / pr, (v.co.y - py) * r / pr
            v.co.x, v.co.y, v.co.z = x + dx * c - dy * s_, y + dx * s_ + dy * c, z
        prev = (x, y, r)
    bm.normal_update()
    turns = 6
    for f in made:
        us = [((math.atan2(l.vert.co.y - prev[1], l.vert.co.x - prev[0]) / math.tau) % 1) * turns for l in f.loops]
        if max(us) - min(us) > turns / 2:
            us = [u + turns if u < turns / 2 else u for u in us]
        for l, u in zip(f.loops, us):
            l[uv].uv = (u, 2 + l.vert.co.z / 4)
            l[col] = (*blend(C['barkTrunk'], C['barkDark'], (-l.vert.normal.z - .2) / .4), 1)
            if nrm:
                l[nrm] = (0, 0, 0, 1)    # the extrusion copied the top ring's sculpt normals: this body keeps its own


def fluted(points, radii, lobes=6, flute=.12, twist=.35, sides=20, phase=0.0):
    """A trunk's tube with fluted bark: each ring swells into `lobes` round ribs that twist as it rises, the ribs
    softening with the radius (a living trunk, not a pipe)."""
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(points):
        a, b = Vector(points[max(0, i - 1)]), Vector(points[min(len(points) - 1, i + 1)])
        ahead = (b - a).normalized()
        up = Vector((0, 1, 0)) if abs(ahead.y) < .95 else Vector((1, 0, 0))
        side = ahead.cross(up).normalized()
        up = side.cross(ahead).normalized()
        f = flute[i] if isinstance(flute, (list, tuple)) else flute
        ring = []
        for k in range(sides):
            t = k / sides * math.tau
            rib = (.5 + .5 * math.cos(lobes * t + phase + twist * i)) ** 2
            r = radii[i] * (1 + f * (rib - .35))
            q = Vector(p) + side * math.cos(t) * r + up * math.sin(t) * r
            ring.append(bm.verts.new(game(*q)))
        rings.append(ring)
    bark_uv(bm, rings, points, sides, radii)
    bm.faces.new(rings[-1])
    return bm


def bark(moss_dir, high=18.0):
    """Bark by the way a corner looks, darker below; the moss up one side is the wood look's."""
    def tint(n, at):
        return blend(C['bark'], C['barkDark'], (-n.z - .2) / .4)
    tint.corner = True
    return tint


def trunk(name, seed, fork=False, faces=FOOT_FACES):
    """A giant of foot radius 1: the sculpted foot of arched roots drawn on upward as one body, with a belly, a lean and
    a slow twist; `fork`: it parts into two limbs at 12-18 m. Limbs go on into the roof."""
    rng, part = random.Random(seed), Part(name, smooth=True)
    lean = [(rng.random() - .5) * 2.4, (rng.random() - .5) * 2.4]
    a = rng.random() * math.tau
    tint = bark((math.cos(a), math.sin(a)))
    squash = 1.3 + rng.random() * .2
    base = FOOT_TOP * squash
    top = 12 + rng.random() * 6 if fork else 40
    rings, heights = [], [base + 2.5, base + 5.5, base + 9, 14.5, 19, 24.5, 31, 40]
    heights = [h for h in heights if h < top - .5] + [top]
    for y in heights:
        k = y / 40
        belly = .14 * math.exp(-((y - 8.5) / 4.5) ** 2)
        # Game (x, z) to Blender (x, -z): the lean and its slow wander.
        gx, gz = lean[0] * k ** 1.4 + math.sin(k * 6 + seed) * .35 * k, lean[1] * k ** 1.4 + math.cos(k * 5 + seed) * .35 * k
        rings.append((y, gx, -gz, (1.0 - .32 * k ** .7 + belly) * (1 - .1 * (y / top) if fork else 1), .07))
    foot(part, faces, turn=seed * .7, squash=squash, grow=rings)
    t0 = [rings[-1][1], top, -rings[-1][2]]
    r0 = rings[-1][3]
    if fork:
        for k, sgn in enumerate((-1, 1)):
            b = a + sgn * (1.3 + rng.random() * .5)
            out = 3 + rng.random() * 2.5
            limb = [[t0[0] + math.cos(b) * out * (j / 6) ** 1.5, t0[1] + (40 - t0[1]) * j / 6, t0[2] + math.sin(b) * out * (j / 6) ** 1.5] for j in range(7)]
            part.add(fluted([[t0[0], t0[1] - 1.5, t0[2]]] + limb[1:], [r0 * .8] + [r0 * (.72 - .3 * j / 6) for j in range(1, 7)], lobes=4, flute=.06, twist=.3, sides=16, phase=seed + k), tint)
        tops = [limb[-1]]
    else:
        tops = [t0]
    for t1 in tops:
        for k in range(3):
            b = k / 3 * math.tau + rng.random()
            far = 4 + rng.random() * 3
            part.add(tube([t1, [t1[0] + math.cos(b) * far * .5, t1[1] + 4, t1[2] + math.sin(b) * far * .5],
                           [t1[0] + math.cos(b) * far, t1[1] + 8, t1[2] + math.sin(b) * far]], [.5, .34, .18], sides=6, rng=rng), mossy(rng))
    return part.finish()


def crown(name, seed, r=9.0, n=6, tones=('crown', 'crownLight', 'crownDark'), detail=(3, 2)):
    """A big closed mass of crown: n rounded lumps, lit tops lighter, undersides dark."""
    rng, part = random.Random(seed), Part(name, smooth=True)
    def tint(f):
        u = up_of(f)
        return C[tones[1]] if u > .5 else C[tones[2]] if u < -.3 else C[tones[0]]
    # Few big closed cushions (06): a wide soft middle and round puffs round it, smooth; the light does the form.
    part.add(lump(0, 0, 0, r * .6, 1.15, .62, 1.15, .05, detail[0], seed), tint)
    for k in range(n):
        a = k / n * math.tau + rng.random() * .6
        d = r * (.5 + rng.random() * .18)
        part.add(lump(math.cos(a) * d, (rng.random() - .2) * r * .22, math.sin(a) * d, r * (.34 + rng.random() * .12), 1, .7, 1, .05, detail[1], seed * 10 + k), tint)
    return part.finish()


def root_wall():
    """A root lying along x from -1 to 1: a long hump that rises out of the ground and sinks back, moss on top."""
    rng, part = random.Random(7), Part('RootWall', smooth=True)
    pts = [[-1.08, -.45, 0], [-.85, .25, .05], [-.6, .7, .08], [-.3, .95, -.04], [0, 1.02, .02], [.3, .97, .06], [.6, .72, -.04],
           [.85, .28, -.05], [1.08, -.45, 0]]
    part.add(tube(pts, [.36, .46, .54, .58, .6, .58, .54, .46, .36], sides=12, rng=rng, wobble=.04), mossy(rng, top=.4))
    return part.finish()


def measure_roots(bm, scale, sides=36):
    """The roots on the ground as segments, for the rules' walls: inner end at the trunk, outer end where a root dives
    into the moss, its width and its top over the ground, in metres in the game's frame (x, z) about the axis."""
    vs = [(v.co.x, v.co.y, v.co.z) for v in bm.verts]
    ground = sorted([(math.atan2(y, x), math.hypot(x, y), x, y) for x, y, z in vs if z < .3 and math.hypot(x, y) > 1.3])
    if not ground:
        return []
    groups, cur = [], [ground[0]]
    for g in ground[1:]:
        if g[0] - cur[-1][0] > .1:
            groups.append(cur)
            cur = [g]
        else:
            cur.append(g)
    groups.append(cur)
    if len(groups) > 1 and groups[0][0][0] + math.tau - groups[-1][-1][0] < .1:
        groups[0] = groups.pop() + groups[0]
    out = []
    for g in groups:
        if len(g) < 6:
            continue
        end = max(g, key=lambda q: q[1])
        a = math.atan2(end[3], end[2])
        ix, iy, ex, ey = math.cos(a) * .9, math.sin(a) * .9, end[2], end[3]
        L = math.hypot(ex - ix, ey - iy)
        ux, uy = (ex - ix) / L, (ey - iy) / L
        perp = sorted(abs((q[2] - ix) * -uy + (q[3] - iy) * ux) for q in g)
        w = max(.3, min(1.1, 2 * perp[int(len(perp) * .8)]))
        top = max((z for x, y, z in vs if abs((x - ix) * -uy + (y - iy) * ux) < w / 2 and .3 < ((x - ix) * ux + (y - iy) * uy) / L <= 1), default=.5)
        out.append([round(ix * scale, 2), round(-iy * scale, 2), round(ex * scale, 2), round(-ey * scale, 2), round(w * scale, 2), round(top * scale, 2)])
    return out


def great_tree():
    """The great tree by the riddle's bank (06's hero object): the sculpt as it came, its arches one sees under, dark
    teal inside, moss on top, a root toward the water and one toward the bank where one stands; its own top ring drawn
    on upward into the roof. Radius 1 at the trunk; the view scales it (GREAT_SCALE)."""
    part = Part('GreatTree', smooth=True)
    rings = [(y, .03 * (y - 3.5), -.02 * (y - 3.5), 1.0 - .018 * (y - 3.5), .06) for y in (4.4, 5.6, 7.2, 9.7, 13, 18)]
    foot(part, int(os.environ.get('FOREST_GREAT_FACES', 12000)), path=FOOT_WIDE, turn=GREAT_TURN, hollows=True,
         fence=lambda x, y: 9.0, grow=rings)
    return part.finish()


def great_lamps():
    """Lamp mushrooms climbing the great tree's flank (06): plump caps out of its sides, their undersides the lamp."""
    part, rng = Part('GreatLamps', smooth=True), random.Random(19)
    mesh = foot_mesh(FOOT_WIDE)
    c, si = math.cos(GREAT_TURN), math.sin(GREAT_TURN)
    spots = []
    for v in mesh.vertices:
        n = v.normal
        if 1.2 < v.co.z < 3.3 and abs(n.z) < .35 and math.hypot(v.co.x, v.co.y) < 1.5:
            if all((v.co - q).length > .4 for q, _ in spots):
                spots.append((v.co.copy(), n.copy()))
    rng.shuffle(spots)
    for co, n in spots[:8]:
        x, y = co.x * c - co.y * si, co.x * si + co.y * c
        nx, ny = n.x * c - n.y * si, n.x * si + n.y * c
        if nx * x + ny * y < 0:
            nx, ny = -nx, -ny
        r = .14 + rng.random() * .09
        gx, gy, gz = x + nx * r * .6, co.z, -(y + ny * r * .6)
        part.add(lump(gx, gy, gz, r, 1.15, .55, 1.15, .03, 2, rng.randint(1, 99)), lambda f: C['fungus'] if up_of(f) > .1 else C['lamp'])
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


def leaf_blade(bm, base, yaw, lift, length, width, rng, cols=(0, 4)):
    """One broad leaf (06's big near leaves): a stalk up and out, a round blade cupped along its middle and bending over
    and down at its tip. A strip of 10 rows across 4 columns."""
    c, s = math.cos(yaw), math.sin(yaw)
    rows = []
    for i in range(5):
        t = i / 4
        out = length * t
        up = lift * math.sin(min(1, t * 1.5) * math.pi * .5) - length * .7 * max(0, t - .4) ** 2
        w = width * math.sin(math.pi * min(1, .08 + t * .95)) ** .55
        row = []
        for k in (-1, -.5, 0, .5, 1):
            cup = .3 * w * (1 - k * k)
            x, z = out, k * w
            row.append(bm.verts.new(game(base[0] + x * c - z * s, base[1] + up + cup, base[2] + x * s + z * c)))
        rows.append(row)
    front = [bm.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k])) for r0, r1 in zip(rows, rows[1:]) for k in range(*cols)]
    # Its back on verts of its own, or the smooth normals of the two sides would cancel.
    back = [g for g in bmesh.ops.duplicate(bm, geom=front)['geom'] if isinstance(g, bmesh.types.BMFace)]
    bmesh.ops.reverse_faces(bm, faces=back)


def leaves():
    """A clump of big leaves near the road (about 1.4 m): five broad blades, bright green, lighter at their tips."""
    rng, part = random.Random(9), Part('Leaves', smooth=True, orient=False)
    for k in range(4):
        shape = (k / 4 * math.tau + rng.random() * .6, .7 + rng.random() * .5, 1.2 + rng.random() * .5, .42 + rng.random() * .12)
        # Its middle darker along the rib, its edges lighter where the light catches the rim.
        for cols, tone in (((1, 3), 'leaf'), ((0, 1), 'leafLight'), ((3, 4), 'leafLight')):
            bm = bmesh.new()
            leaf_blade(bm, (0, 0, 0), *shape, rng, cols=cols)
            part.add(bm, tone)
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


def stone():
    """A round stone of the shallows, radius 1 (the view scales it): smooth, grey-brown, a moss cushion on its top."""
    part = Part('Stone', smooth=True)
    part.add(lump(0, 0, 0, 1, 1.1, .8, 1, .08, 2, 17), lambda f: C['moss'] if up_of(f) > .6 else C['stone'])
    return part.finish()


def tuft():
    """A tuft of short grass (about 0.5 m), a dozen soft blades leaning out, green at the root, lighter at the tip."""
    rng, part = random.Random(15), Part('Tuft')
    for k in range(7):
        a, d = rng.random() * math.tau, rng.random() * .18
        x, z, h = math.cos(a) * d, math.sin(a) * d, .35 + rng.random() * .25
        lean = .12 + rng.random() * .15
        part.add(tube([[x, 0, z], [x + math.cos(a) * lean * .5, h * .6, z + math.sin(a) * lean * .5], [x + math.cos(a) * lean, h, z + math.sin(a) * lean]],
                      [.03, .02, .005], sides=3, cap=False), lambda f: C['tuftTip'] if f.calc_center_median().z > .2 else C['tuft'])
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
    """The burning tree: dead, black, hollow, burning from inside: a twisted trunk whose bark cracks open in glowing
    seams (the colour the lamp look lights), crooked bare branches at 5.5-7.5 m whose tips hold the flames as leaves."""
    rng, part = random.Random(31), Part('EmberTrunk', smooth=True)
    pts = [[math.sin(i * .9) * .35, i * 1.1, math.cos(i * .7) * .3] for i in range(8)]
    def cracked(f):
        at = f.calc_center_median()
        seam = math.sin(math.atan2(at.y, at.x) * 5 + at.z * .9)
        # Thin seams near the eye (under 3 m the scene's close shots look at the hollow), wider up the trunk.
        return C['emberGlow'] if seam > (.95 if at.z < 3 else .84) and at.z < 6.5 else C['ember']
    part.add(tube(pts, [.95 - i * .07 for i in range(8)], sides=16, rng=rng, wobble=.06), cracked)
    for k in range(4):
        part.add(buttress(k / 4 * math.tau + .3, 1.8, 2.2, .3, rng), lambda f: C['ember'])
    tips = []
    for k in range(6):
        a, h = k / 6 * math.tau + rng.random() * .5, 5.4 + rng.random() * 2.2
        base = pts[min(7, int(h / 1.1))]
        out = 1.6 + rng.random() * 1.2
        branch = [[base[0], h, base[2]], [base[0] + math.cos(a) * out * .45, h + .6, base[2] + math.sin(a) * out * .45],
                  [base[0] + math.cos(a + .3) * out * .8, h + .7 + rng.random() * .6, base[2] + math.sin(a + .3) * out * .8],
                  [base[0] + math.cos(a + .1) * out, h + 1.4 + rng.random() * .8, base[2] + math.sin(a + .1) * out]]
        part.add(tube(branch, [.24, .16, .1, .05], sides=6, rng=rng, wobble=.1), cracked)
        tips.append(branch[-1])
    # The tips hold the flames (beings.js): src/view/stages/isle/forest/land.js EMBER_TIPS keeps these numbers.
    print('EMBER_TIPS', [[round(v, 2) for v in t] for t in tips])
    return part.finish()


def root_arch(name, span, high, seed):
    """A gate of root over a way where it leaves a room (the chain of rooms): one root bowed from foot to foot, `span` m
    from the middle to each foot and its top `high` m over the ground, a thinner root wound round it, and each foot
    spread into the moss as short roots. In metres, drawn unscaled: the way's x across, its middle at x = 0."""
    rng, part = random.Random(seed), Part(name, smooth=True)
    n = 13
    bow = []
    for i in range(n):
        t = i / (n - 1) * 2 - 1
        bow.append([t * span * (1 + .06 * (1 - t * t)), high * (1 - abs(t) ** 2.4) - .5, (rng.random() - .5) * .25])
    radii = [.85 - .45 * (1 - abs(i / (n - 1) * 2 - 1) ** 1.5) for i in range(n)]
    tint = bark((0, 1))
    part.add(tube(bow, radii, sides=14, rng=rng, wobble=.06), tint)
    wound = [[p[0] + math.sin(i * 1.3) * .1, p[1] + math.cos(i * 1.1) * .28 * (1 - abs(i / (n - 1) * 2 - 1)), p[2] + math.sin(i * 1.1 + 1) * .5 * r]
             for i, (p, r) in enumerate(zip(bow, radii))]
    part.add(tube(wound, [r * .38 for r in radii], sides=8, rng=rng, wobble=.08), tint)
    for side in (-1, 1):
        for k in range(3):
            a = (k - 1) * .9 + (rng.random() - .5) * .4
            dx, dz = side * math.cos(a), math.sin(a)
            ln = 1.4 + rng.random() * .9
            part.add(tube([[side * span, .3, 0], [side * span + dx * ln * .5, -.05, dz * ln * .5], [side * span + dx * ln, -.45, dz * ln]],
                          [.42, .26, .1], sides=8, rng=rng, wobble=.05), tint)
    return part.finish()


# ---------------------------------------------------------------- build
bpy.ops.wm.read_factory_settings(use_empty=True)
for i in range(3):
    trunk(f'Trunk{i}', 101 + i * 17, fork=i == 1)
    crown(f'Crown{i}', 201 + i * 13)
# Behind the real giants: flat teal silhouettes, a few faces each, that the air finishes (no shadow, no light).
far = Part('TrunkFar', smooth=True)
far.add(tube([[0, -.3, 0], [0, 2.5, 0], [.2, 14, .1], [.5, 40, .3]], [2.2, 1.1, .95, .7], sides=6, cap=False), 'silhouette')
far.finish()
# Gold at eye level (06): a low limb out of a giant with three cushions on it, about 12-20 m up, backlit.
low = Part('LowCrown', smooth=True)
low.add(tube([[0, 0, 0], [2.5, 2.2, .3], [5.5, 3.4, -.2], [8, 3.8, .4]], [.55, .4, .28, .16], sides=8), bark((0, 1)))
# Its cloud of gold (puffs and leaf clusters) is the view's (forest/land.js goldCloud), round the limb's end.
low.finish()
# The giants near the road that are not whole: the same giant on a light foot.
trunk('TrunkMid', 151, faces=2200)
# The phone's giants by the road: the same giant on the lightest foot.
trunk('TrunkLite', 151, faces=1100)
crown('Lump', 301, r=11, n=3, detail=(1, 1))
# The closed wood's first row (the rooms' rims): trunks that grow up out of the wall's slope, their feet buried in it,
# so only a shaft of bark: round enough at arm's length (12 sides), a lean and a swell where they leave the slope.
for i, seed in enumerate((401, 419)):
    # (and the phone's: the same trunk round in 6 sides)
    for suffix, sides in (('', 12), ('Low', 6)):
        rng = random.Random(seed)
        lx, lz = (rng.random() - .5) * 1.6, (rng.random() - .5) * 1.6
        rim = Part(f'TrunkRim{i}{suffix}', smooth=True)
        rim.add(tube([[0, -.5, 0], [lx * .05, 3, lz * .05], [lx * .25, 9, lz * .25], [lx * .55, 18, lz * .55], [lx, 30, lz], [lx * 1.2, 41, lz * 1.2]],
                     [1.35, 1.12, .98, .9, .8, .7], sides=sides, rng=rng, wobble=.05, cap=False), bark((math.cos(seed), math.sin(seed))))
        rim.finish()
root_wall()
root_arch('ArchRoad', 5.1, 7.2, 501)
root_arch('ArchAbove', 3.4, 6.2, 517)
root_arch('ArchSecret', 2.8, 4.4, 533)
great_tree()
great_lamps()
elder()
elder_shelf()
crown('ElderCrown', 401, r=28, n=9, tones=('gold', 'goldLight', 'fungus'))
ember_trunk()
lamp()
leaves()
vine()
stone()
tuft()
reed()
total = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('FOREST', total, 'triangles')
for o in bpy.data.objects:
    o.select_set(o.type == 'MESH')
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_normals=True, export_materials='NONE', export_vertex_color='ACTIVE',
                          export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
print('WROTE', OUT)
