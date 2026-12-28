"""Builds public/ship.glb: the wreck on the shore, one ship's hull of planks in two states, as good simple forms.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/ship.py

The ship: 26 m long, 7.2 m in the beam, a hull of ten strakes of weathered planks over a dark band of weed at the
keel and a slate-teal band of old paint, a deck of bleached planks with rails, a cabin at the stern, a bowsprit, a
rudder and one mast with its yard.

- `ShipWhole`: the whole ship thrown on its port side on the sand (rolled 88 degrees), its deck a wall, its mast lying out level from it
  a few metres above the ground: a bridge.
- `ShipBroken`: the same hull broken in half at its mast, the planks ragged at the break: the stern half (with the
  cabin) settled nearly upright, the bow half a little apart, nose up; their decks one can walk, and the fallen mast
  lying across the gap from one deck to the other: a bridge. The mast's top and its yard lie on the sand beside.

One material `Ship` over one small atlas of flat colours, as the Hearth's. Coordinates: metres, the bow toward +x,
the ground at y 0 (the keel at the sand); the game places it. The scene's extras `ship`: its size, and for each state
the two ends of its mast bridge and the height of its decks, in the file's own axes (x, y up, z).
"""
import math
import random
import subprocess
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from finish_glb import finish_glb  # noqa: E402

OUT = ROOT / 'public' / 'ship.glb'
LONG, BEAM, DEEP = 26.0, 7.2, 4.2
STATIONS, STRAKES = 30, 10
BREAK = .5                                   # the hull breaks at its mast

COLOURS = {
    'plank': (.45, .36, .27), 'plank2': (.39, .31, .24), 'wale': (.24, .2, .17), 'weed': (.26, .3, .22),
    'paint': (.2, .29, .32), 'deck': (.56, .5, .42), 'deck2': (.5, .44, .37), 'dark': (.1, .09, .09),
    'iron': (.2, .2, .21), 'rope': (.5, .44, .34), 'mast': (.42, .33, .25), 'cabin': (.36, .29, .22),
    'roof': (.3, .3, .3), 'sail': (.76, .72, .64),
}
NAMES = list(COLOURS)
GRIDN, CELL = 4, 16
bpy.ops.wm.read_factory_settings(use_empty=True)


def uv_of(colour):
    i = NAMES.index(colour)
    u, v = i % GRIDN, i // GRIDN
    return ((u + .5) / GRIDN, 1 - (v + .5) / GRIDN)


def half_beam(s):
    """Half the ship's width at the deck, s from the stern (0) to the bow (1): a broad transom, the widest a little
    aft of the middle, a fine bow."""
    if s < .45:
        return BEAM / 2 * (.66 + .34 * math.sin(math.pi / 2 * s / .45))
    return BEAM / 2 * max(.04, (1 - ((s - .45) / .55) ** 2.2)) ** .5


def sheer(s):
    """The deck's edge above the keel: higher at bow and stern."""
    return DEEP + (1.4 if s > .45 else .9) * ((s - .45) / (.55 if s > .45 else .45)) ** 2


def hull_point(s, u, side):
    """A point of the hull's skin: s along it, u from the keel (0) to the deck's edge (1), side +1 port, -1 starboard."""
    a = u * math.pi / 2
    return Vector((s * LONG, side * half_beam(s) * math.sin(a) ** .55, sheer(s) * (1 - math.cos(a)) ** .9))


def strake_colour(k):
    return 'weed' if k < 2 else 'paint' if k == 2 else 'wale' if k == STRAKES - 1 else ('plank' if k % 2 else 'plank2')


class Kit:
    """Builds one mesh piece by piece; every piece one colour of the atlas."""

    def __init__(self, name):
        self.name, self.bm = name, bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UV')

    def take(self, bm, colour, matrix=None, thick=0.0):
        mesh = bpy.data.meshes.new('tmp')
        bm.to_mesh(mesh)
        bm.free()
        if thick:                                       # thick planks: the skin made solid, inward
            o = bpy.data.objects.new('tmp', mesh)
            bpy.context.scene.collection.objects.link(o)
            m = o.modifiers.new('Thick', 'SOLIDIFY')
            m.thickness, m.offset, m.use_even_offset = thick, -1, True
            dg = bpy.context.evaluated_depsgraph_get()
            done = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
            bpy.data.objects.remove(o)
            bpy.data.meshes.remove(mesh)
            mesh = done
        if matrix is not None:
            mesh.transform(matrix)
        start = len(self.bm.faces)
        self.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
        self.bm.faces.ensure_lookup_table()
        for f in self.bm.faces[start:]:
            u, v = uv_of(colour(f) if callable(colour) else colour)
            for loop in f.loops:
                loop[self.uv].uv = (u, v)

    def finish(self, matrix=Matrix()):
        bmesh.ops.transform(self.bm, matrix=matrix, verts=self.bm.verts)
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        print(self.name, len(mesh.polygons), 'triangles')
        return obj


def box(size, at, colour, kit, turn=Matrix()):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    kit.take(bm, colour, matrix=Matrix.Translation(at) @ turn)


def spar(a, b, r0, r1, colour, kit, segments=8):
    """A round pole from a to b, r0 thick at a and r1 at b."""
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=r0, radius2=r1, depth=(b - a).length)
    turn = (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    kit.take(bm, colour, matrix=Matrix.Translation((a + b) / 2) @ turn)


def build(name, parts):
    """parts: [(stern s, bow s, ragged at the stern end, ragged at the bow end, matrix)] of one hull, cut and placed."""
    kit = Kit(name)
    rng = random.Random(7)
    for s0, s1, rag0, rag1, m in parts:
        cut0 = [s0 * STATIONS + (rng.randint(-2, 2) if rag0 else 0) for _ in range(STRAKES)]
        cut1 = [s1 * STATIONS + (rng.randint(-2, 2) if rag1 else 0) for _ in range(STRAKES)]
        piece = Kit('piece')
        bm = bmesh.new()
        for side in (1, -1):
            for i in range(STATIONS):
                for k in range(STRAKES):
                    if not cut0[k] <= i < cut1[k]:
                        continue
                    pts = [hull_point(a / STATIONS, b / STRAKES, side) for a, b in ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))]
                    vs = [bm.verts.new(p) for p in pts]
                    bm.faces.new(vs if side < 0 else vs[::-1])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        piece.take(bm, 'plank', thick=.16)
        # Colour each face by its strake: the height of its middle on the hull at its station.
        for f in piece.bm.faces:
            c = f.calc_center_median()
            s = min(max(c.x / LONG, 0), 1)
            u = math.acos(max(-1, min(1, 1 - (max(c.z, 0) / sheer(s)) ** (1 / .9)))) / (math.pi / 2)
            k = min(STRAKES - 1, int(u * STRAKES + .5 * (c.z > 0 and u * STRAKES % 1 > .98)))
            uu, vv = uv_of(strake_colour(k))
            for loop in f.loops:
                loop[piece.uv].uv = (uu, vv)
        # The deck: bleached planks across, six strips, a little below the deck's edge, ragged where the hull is.
        STRIPS = 6
        for i in range(STATIONS):
            for j in range(STRIPS):
                lo = cut0[min(STRAKES - 1, j + 3)] if rag0 else s0 * STATIONS
                hi = cut1[min(STRAKES - 1, j + 3)] if rag1 else s1 * STATIONS
                if not lo <= i < hi:
                    continue
                a, b = i / STATIONS, (i + 1) / STATIONS
                za, zb = sheer(a) - .3, sheer(b) - .3
                wa, wb = half_beam(a) - .1, half_beam(b) - .1
                ya0, ya1 = -wa + 2 * wa * j / STRIPS, -wa + 2 * wa * (j + 1) / STRIPS
                yb0, yb1 = -wb + 2 * wb * j / STRIPS, -wb + 2 * wb * (j + 1) / STRIPS
                dm = bmesh.new()
                vs = [dm.verts.new(p) for p in ((a * LONG, ya0, za), (b * LONG, yb0, zb), (b * LONG, yb1, zb), (a * LONG, ya1, za))]
                dm.faces.new(vs[::-1])
                piece.take(dm, 'deck' if j % 2 else 'deck2', thick=.12)
        # Rails: posts along both deck edges, a rail on them; some posts gone.
        lo, hi = (min(cut0) if rag0 else s0 * STATIONS) / STATIONS, (max(cut1) if rag1 else s1 * STATIONS) / STATIONS
        n = int((hi - lo) * LONG / 1.4)
        for side in (1, -1):
            last = None
            for t in np.linspace(lo + .01, hi - .01, max(n, 2)):
                if rng.random() < .22:
                    last = None
                    continue
                p = Vector((t * LONG, side * (half_beam(t) - .08), sheer(t) + .45))
                box((.12, .12, .9), p, 'wale', piece)
                if last is not None:
                    spar(last + Vector((0, 0, .45)), p + Vector((0, 0, .45)), .06, .06, 'wale', piece, segments=4)
                last = p
        # The cabin at the stern, the rudder and the bowsprit, on the pieces that have them.
        if s0 == 0:
            z = sheer(.12) - .3
            box((4.6, half_beam(.12) * 1.6, 2.3), (.12 * LONG, 0, z + 1.15), 'cabin', piece)
            box((5.0, half_beam(.12) * 1.7, .2), (.12 * LONG, 0, z + 2.4), 'roof', piece)
            box((.06, 1.0, 1.7), (.12 * LONG + 2.31, 0, z + .85), 'dark', piece)
            for y in (-1.6, 1.6):
                box((.06, .7, .6), (.12 * LONG + 2.31, y, z + 1.5), 'dark', piece)
            box((1.4, .2, 3.4), (-.4, 0, 2.1), 'wale', piece)
        if s1 == 1:
            spar((LONG - .3, 0, sheer(1) - .2), (LONG + 4.5, 0, sheer(1) + 1.6), .22, .1, 'mast', piece)
        piece.bm.to_mesh(mesh := bpy.data.meshes.new('p'))
        piece.bm.free()
        mesh.transform(m)
        kit.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
    return kit


def turned(roll=0, pitch=0, at=(0, 0, 0), about=(0, 0, 0)):
    """Roll about the keel line (+ to port), pitch about the beam (+ nose up), about a point, then moved."""
    about = Vector(about)
    return (Matrix.Translation(Vector(at) + about) @ Matrix.Rotation(math.radians(-pitch), 4, 'Y')
            @ Matrix.Rotation(math.radians(roll), 4, 'X') @ Matrix.Translation(-about))


def lowest(kit, m):
    return min((m @ v.co).z for v in kit.bm.verts)


extras = {'long': LONG, 'beam': BEAM}
MAST_AT = BREAK * LONG
MAST_LONG = 17.0

# The whole ship on its port side: rolled 88 degrees, its keel half in the sand, its mast level out to port.
whole = build('ShipWhole', [(0, 1, False, False, Matrix())])
roll = turned(roll=88)
spar((MAST_AT, 0, sheer(BREAK) - .3), (MAST_AT, 0, sheer(BREAK) + MAST_LONG), .34, .2, 'mast', whole)
spar((MAST_AT - 5, 0, sheer(BREAK) + 11), (MAST_AT + 5, 0, sheer(BREAK) + 11), .15, .15, 'mast', whole)
spar((MAST_AT, 0, sheer(BREAK) + MAST_LONG - .2), (MAST_AT, 0, sheer(BREAK) - 2), .02, .02, 'rope', whole, segments=3)
sink = -lowest(whole, roll) - .5
m_whole = Matrix.Translation((0, 0, sink)) @ roll
foot, tip = m_whole @ Vector((MAST_AT, 0, sheer(BREAK))), m_whole @ Vector((MAST_AT, 0, sheer(BREAK) + MAST_LONG))
whole_obj = whole.finish(m_whole)
extras['whole'] = {'mast': [[round(foot.x, 2), round(foot.z, 2), round(-foot.y, 2)], [round(tip.x, 2), round(tip.z, 2), round(-tip.y, 2)]]}

# Broken in half at the mast: the stern half nearly upright, the bow half 4 m on and nose up; the mast across.
stern_m = turned(roll=-5, pitch=-3, about=(MAST_AT * .5, 0, 0), at=(0, 0, -.5))
bow_m = turned(roll=9, pitch=7, about=(MAST_AT * 1.5, 0, 0), at=(4.2, .6, -.6))
broken = build('ShipBroken', [(0, BREAK - .02, False, True, stern_m), (BREAK + .04, 1, True, False, bow_m)])
a = stern_m @ Vector((MAST_AT - 3.5, -.4, sheer(BREAK - .12) - .18))
b = bow_m @ Vector((MAST_AT + 5.5, .5, sheer(BREAK + .2) - .18))
up = Vector((0, 0, .3))
spar(a + up, b + up, .32, .26, 'mast', broken)
spar(b + up, b + up + (b - a).normalized() * 1.2 + Vector((0, 0, -.5)), .26, .22, 'mast', broken)
# The mast's top and its yard on the sand beside, a torn sail under them.
spar((MAST_AT + 3, 6.5, .2), (MAST_AT + 9.5, 9.5, .2), .22, .18, 'mast', broken)
spar((MAST_AT + 1, 9, .15), (MAST_AT + 11, 7.5, .15), .14, .14, 'mast', broken)
sail = bmesh.new()
vs = [sail.verts.new(p) for p in ((MAST_AT + 3, 8.6, .16), (MAST_AT + 8, 8.2, .16), (MAST_AT + 7.2, 11.5, .05), (MAST_AT + 2.8, 11.2, .05))]
sail.faces.new(vs)
broken.take(sail, 'sail', thick=.04)
broken_obj = broken.finish()
extras['broken'] = {'mast': [[round(p.x, 2), round(p.z + .3 + .32, 2), round(-p.y, 2)] for p in (a, b)],
                    'decks': {'stern': round((stern_m @ Vector((MAST_AT * .5, 0, sheer(.25) - .18))).z, 2),
                              'bow': round((bow_m @ Vector((MAST_AT * 1.5, 0, sheer(.75) - .18))).z, 2)}}

# One material over one small atlas of flat colours.
pixels = np.zeros((GRIDN * CELL, GRIDN * CELL, 4), dtype=np.float32)
pixels[..., 3] = 1
for i, name in enumerate(NAMES):
    u, v = i % GRIDN, i // GRIDN
    pixels[(GRIDN - 1 - v) * CELL:(GRIDN - v) * CELL, u * CELL:(u + 1) * CELL, :3] = COLOURS[name]
image = bpy.data.images.new('ShipAtlas', GRIDN * CELL, GRIDN * CELL)
image.pixels[:] = pixels.ravel()
image.file_format = 'PNG'
mat = bpy.data.materials.new('Ship')
mat.use_nodes = True
tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
tex.image, tex.interpolation = image, 'Closest'
mat.node_tree.links.new(tex.outputs['Color'], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
for o in (whole_obj, broken_obj):
    o.data.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    triangles = sum(len(p.vertices) - 2 for p in o.data.polygons)
    assert triangles <= 8000, (o.name, triangles)
bpy.context.scene['ship'] = extras
print('SHIP', extras)
for o in bpy.data.objects:
    o.select_set(o.type == 'MESH')
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True, export_yup=True,
                          export_apply=True, export_extras=True, export_image_format='WEBP')
for step in ('weld', 'quantize --quantize-normal 8 --quantize-texcoord 8', 'prune'):
    subprocess.run(f'npx --yes @gltf-transform/cli@4 {step.split()[0]} "{OUT}" "{OUT}" {" ".join(step.split()[1:])}', shell=True, check=True, capture_output=True)
finish_glb(OUT, animated=False)
print('WROTE', OUT)
