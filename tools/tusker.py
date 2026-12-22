"""Builds public/tusker.glb: the Tusker, the meadow's boar of ruin stones, made here in Blender 5.1 from cut blocks
and columns (its Tripo model melted into a soft lump; stone wants hard parts).

  blender -b -P tools/tusker.py -- public/tusker.glb

A big foe: one skinned body `TuskerBody` (one material: a small palette texture, at most 3 000 triangles). Each part
is a block on one bone, no soft bending: a broad body with a hump, a big head held low with a blunt snout, two huge
pale fluted columns for tusks, small violet eyes under a heavy brow, four block legs with carved bands, moss and a
broken arch on its back, a stone curl of a tail. Its motions: Idle (head low, it snorts), Walk, Run, Charge (two hoof
scrapes with its head down, the wind-up anyone can read, then it rushes; the game moves it), Gore (head low, then the
tusks rip up), Hurt, Thrown and Death (it sinks and breaks; the game turns it to ash). The blow table and its height
and length are in the scene's extras `tusker`.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Rigged  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1:][0]

# The palette: one small texture, a cell per colour; each face points its UVs at its cell's middle.
PALETTE = {'stone': (.78, .78, .8), 'shade': (.6, .6, .64), 'ivory': (.93, .9, .82), 'moss': (.36, .52, .16),
           'eye': (.72, .42, 1.0), 'dark': (.16, .14, .17), 'band': (.68, .67, .71), 'flower': (.97, .96, .9)}
CELLS = {name: ((i % 4 + .5) / 4, (i // 4 + .5) / 4) for i, name in enumerate(PALETTE)}


def palette_image():
    size = 64
    image = bpy.data.images.new('TuskerPalette', size, size)
    names, px = list(PALETTE), []
    for y in range(size):
        for x in range(size):
            cell = (y * 4 // size) * 4 + x * 4 // size
            px += [*(PALETTE[names[cell]] if cell < len(names) else (.5, .5, .5)), 1]
    image.pixels[:] = px
    image.pack()
    return image


class Kit:
    """Blocks, columns and balls, each painted one colour of the palette and tied to one bone."""

    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.deform = self.bm.verts.layers.deform.verify()
        self.bones = []

    def finish(self, before, colour, bone):
        faces = [f for f in self.bm.faces if f.index == -1 or f not in before]
        if bone not in self.bones:
            self.bones.append(bone)
        group = self.bones.index(bone)
        for f in faces:
            for loop in f.loops:
                loop[self.uv].uv = CELLS[colour]
            for v in f.verts:
                v[self.deform].clear()
                v[self.deform][group] = 1.0
        self.bm.faces.index_update()

    def block(self, centre, size, colour, bone, turn=(0, 0, 0), bevel=.07):
        before = set(self.bm.faces)
        made = bmesh.ops.create_cube(self.bm, size=1)['verts']
        bmesh.ops.scale(self.bm, vec=size, verts=made)
        if bevel:
            edges = list({e for v in made for e in v.link_edges})
            bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=2, affect='EDGES')
        mine = [v for v in self.bm.verts if any(f not in before for f in v.link_faces)]
        bmesh.ops.rotate(self.bm, verts=mine, cent=(0, 0, 0),
                         matrix=Matrix.Rotation(turn[2], 3, 'Z') @ Matrix.Rotation(turn[1], 3, 'Y') @ Matrix.Rotation(turn[0], 3, 'X'))
        bmesh.ops.translate(self.bm, vec=centre, verts=mine)
        self.finish(before, colour, bone)

    def column(self, base, direction, length, radius, colour, bone, flutes=10, curve=0.0, up=Vector((0, 0, 1))):
        """A fluted column from `base` along `direction`, bending toward `up` by `curve`, closed at both ends."""
        before = set(self.bm.faces)
        rows, n = [], flutes * 2
        d = Vector(direction).normalized()
        side = d.cross(up).normalized() if abs(d.dot(up)) < .99 else Vector((1, 0, 0))
        normal = side.cross(d).normalized()
        steps = 6
        for k in range(steps + 1):
            t = k / steps
            centre = Vector(base) + d * length * t + normal * curve * t * t * length
            r = radius * (1 - .3 * t) * (1.12 if k == 0 else 1)
            ring = []
            for i in range(n):
                a = 2 * math.pi * i / n
                rr = r * (1 - .1 * (i % 2)) if 0 < k < steps else r
                ring.append(self.bm.verts.new(centre + (side * math.cos(a) + normal * math.sin(a)) * rr))
            rows.append(ring)
        for a_, b_ in zip(rows, rows[1:]):
            for i in range(n):
                self.bm.faces.new((a_[i], a_[(i + 1) % n], b_[(i + 1) % n], b_[i]))
        self.bm.faces.new(rows[0][::-1])
        self.bm.faces.new(rows[-1])
        self.finish(before, colour, bone)

    def ball(self, centre, radius, colour, bone, squash=(1, 1, 1)):
        before = set(self.bm.faces)
        made = bmesh.ops.create_uvsphere(self.bm, u_segments=8, v_segments=6, radius=radius)['verts']
        bmesh.ops.scale(self.bm, vec=squash, verts=made)
        bmesh.ops.translate(self.bm, vec=centre, verts=made)
        self.finish(before, colour, bone)


def build():
    k = Kit()
    # The body: stacked ruin blocks, broad and deep, a hump over the shoulders, a carved band round its middle.
    k.block((.18, 0, .8), (.62, .9, .62), 'stone', 'Body', bevel=.12)
    k.block((-.32, 0, .78), (.5, .84, .56), 'shade', 'Body', bevel=.12)
    k.block((.22, 0, 1.12), (.6, .76, .26), 'stone', 'Body', bevel=.1)
    k.block((-.3, 0, 1.03), (.44, .68, .2), 'stone', 'Body', bevel=.08)
    k.block((-.05, 0, .56), (1.16, .92, .08), 'band', 'Body', bevel=.03)
    # Moss over its back and shoulders, and daisies.
    for x, y, w, z in ((.28, .14, .56, 1.24), (.12, -.2, .44, 1.22), (-.25, -.1, .46, 1.12), (-.34, .22, .34, 1.1), (.4, -.36, .3, 1.0)):
        k.block((x, y, z), (w, w * .8, .08), 'moss', 'Body', turn=(0, 0, x * 2), bevel=.035)
    for x, y in ((.3, .22), (-.2, -.25), (.05, .3)):
        k.ball((x, y, 1.3), .04, 'flower', 'Body', squash=(1, 1, .5))
    # The broken arch on its back: two posts, one lintel resting on the taller one and broken off.
    k.block((-.18, .2, 1.36), (.13, .13, .42), 'stone', 'Crest')
    k.block((-.18, -.2, 1.3), (.13, .13, .3), 'shade', 'Crest')
    k.block((-.18, .05, 1.6), (.15, .46, .1), 'stone', 'Crest', turn=(.25, 0, 0))
    # The head: a big block held low, a heavy brow, a broad blunt snout, small violet eyes, the two column-tusks.
    k.block((.68, 0, .62), (.56, .68, .52), 'stone', 'Head', bevel=.12)
    k.block((.84, 0, .9), (.26, .72, .14), 'shade', 'Head', bevel=.05)
    k.column((.92, 0, .52), (1, 0, 0), .2, .19, 'shade', 'Head', flutes=8)
    k.ball((1.13, .065, .52), .04, 'dark', 'Head')
    k.ball((1.13, -.065, .52), .04, 'dark', 'Head')
    k.ball((.95, .22, .78), .05, 'eye', 'Head', squash=(.6, 1, .8))
    k.ball((.95, -.22, .78), .05, 'eye', 'Head', squash=(.6, 1, .8))
    for side in (1, -1):
        k.column((.9, side * .3, .44), (1, side * .25, .12), .66, .095, 'ivory', 'Head', curve=.6)
        k.block((.9, side * .3, .44), (.17, .17, .17), 'band', 'Head', bevel=.03)          # the socket ring
        k.block((.64, side * .36, .9), (.12, .07, .18), 'shade', 'Head', turn=(side * .4, 0, 0), bevel=.03)   # an ear
    # Four block legs with carved bands and hoof blocks.
    for x, end in ((.38, 'F'), (-.38, 'B')):
        for y, side in ((.27, 'L'), (-.27, 'R')):
            leg = f'Leg{end}{side}'
            k.block((x, y, .32), (.32, .3, .5), 'stone', leg, bevel=.08)
            k.block((x, y, .3), (.35, .33, .09), 'band', leg, bevel=.025)
            k.block((x + .03, y, .07), (.38, .34, .14), 'shade', leg, bevel=.05)
    # The tail: a short stone curl.
    k.column((-.62, 0, .9), (-1, 0, .6), .2, .05, 'shade', 'Tail', flutes=4, curve=1.2)
    mesh = bpy.data.meshes.new('TuskerBody')
    bmesh.ops.recalc_face_normals(k.bm, faces=k.bm.faces)
    bmesh.ops.triangulate(k.bm, faces=k.bm.faces)
    k.bm.to_mesh(mesh)
    k.bm.free()
    o = bpy.data.objects.new('TuskerBody', mesh)
    bpy.context.scene.collection.objects.link(o)
    for name in k.bones:
        o.vertex_groups.new(name=name)
    mat = bpy.data.materials.new('TuskerStone')
    mat.use_nodes = True
    tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image = palette_image()
    tex.interpolation = 'Closest'
    mat.node_tree.links.new(tex.outputs['Color'], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    mesh.materials.append(mat)
    print('BUILT', len(mesh.polygons), 'triangles')
    return o


BONES = [('Root', (0, 0, 0), (0, 0, .3), None),
         ('Body', (-.4, 0, .75), (.3, 0, .78), 'Root'),
         ('Head', (.38, 0, .7), (.95, 0, .5), 'Body'),
         ('Crest', (-.18, 0, 1.1), (-.18, 0, 1.6), 'Body'),
         ('Tail', (-.6, 0, .85), (-.8, 0, .95), 'Body')]
for x, end in ((.38, 'F'), (-.38, 'B')):
    for y, side in ((.27, 'L'), (-.27, 'R')):
        BONES.append((f'Leg{end}{side}', (x, y, .55), (x, y, .0), 'Body'))

bpy.ops.wm.read_factory_settings(use_empty=True)
source = build()
HIGH = 1.68                                             # the built boar's height before Rigged makes it 1 tall
fig = Rigged(source, 'Tusker', triangles=3000,
             bones=[(n, tuple(c / HIGH for c in h), tuple(c / HIGH for c in t), p) for n, h, t, p in BONES], rigid='keep')
LEGS = ('FL', 'FR', 'BL', 'BR')


def pose(lean=0, head=0, head_side=0, legs=None, crest=0, tail=0, roll=0, at=(0, 0, 0)):
    """lean: body tips its front down; head: nods down; legs: {leg: degrees swung back (+) or forward (-)};
    roll: falls on its side."""
    turns = {'Body': (roll, lean, 0), 'Head': (0, head, head_side), 'Crest': (0, crest, 0), 'Tail': (0, 0, tail)}
    for leg in LEGS:
        turns['Leg' + leg] = (0, (legs or {}).get(leg, 0), 0)
    return dict(turns=turns, at=at)


# Its head is always held low, tusks forward: that is what says it charges.
fig.clip('Idle', 2.6, [
    (0, pose(head=10, lean=3)),
    (.3, pose(head=16, lean=4, at=(0, 0, -.006))),
    (.45, pose(head=4, lean=3, at=(0, 0, .004), tail=20)),
    (.7, pose(head=12, lean=3)),
], loop=True)


def trot(name, seconds, swing, bounce):
    keys = []
    for i in range(8):
        t = i / 8
        s = math.sin(2 * math.pi * t) * swing
        keys.append((t, pose(legs={'FL': s, 'BR': s, 'FR': -s, 'BL': -s}, head=8 + 3 * math.cos(4 * math.pi * t),
                             at=(0, 0, abs(math.sin(2 * math.pi * t)) * bounce), tail=10 * math.sin(2 * math.pi * t))))
    fig.clip(name, seconds, keys, loop=True)


trot('Walk', .9, 22, .012)
trot('Run', .5, 34, .025)

LOW = pose(lean=8, head=22, legs={'FL': -10, 'FR': -10, 'BL': 10, 'BR': 10}, at=(-.03, 0, 0))
SCRAPE = pose(lean=8, head=22, legs={'FL': -10, 'FR': 34, 'BL': 10, 'BR': 10}, at=(-.03, 0, 0))
fig.clip('Charge', 2.0, [
    (0, pose(head=10)),
    (.12, LOW), (.22, SCRAPE), (.32, LOW), (.42, SCRAPE), (.52, LOW),
    (.6, pose(lean=12, head=26, legs={'FL': -40, 'FR': -30, 'BL': 40, 'BR': 30}, at=(.04, 0, .03))),
    (.75, pose(lean=12, head=26, legs={'FL': 36, 'FR': 26, 'BL': -30, 'BR': -40}, at=(.04, 0, .05))),
    (.9, pose(lean=12, head=26, legs={'FL': -40, 'FR': -30, 'BL': 40, 'BR': 30}, at=(.04, 0, .03))),
    (1, pose(head=10)),
], hit=.6, done=.9, end=.98)

fig.clip('Gore', 1.6, [
    (0, pose(head=10)),
    (.4, pose(lean=10, head=32, legs={'FL': -16, 'FR': -16, 'BL': 6, 'BR': 6}, at=(-.04, 0, 0))),
    (.5, pose(lean=12, head=36, legs={'FL': -18, 'FR': -18, 'BL': 6, 'BR': 6}, at=(-.05, 0, 0))),
    (.58, pose(lean=-14, head=-30, legs={'FL': -30, 'FR': -30, 'BL': 10, 'BR': 10}, at=(.06, 0, .06), crest=-6)),
    (.7, pose(lean=-10, head=-24, legs={'FL': -20, 'FR': -20, 'BL': 8, 'BR': 8}, at=(.05, 0, .03))),
    (1, pose(head=10)),
], hit=.56, done=.66, end=.86)

fig.clip('Hurt', .5, [(0, pose(head=10)), (.3, pose(lean=-8, head=-12, head_side=12, at=(-.04, 0, .01))), (1, pose(head=10))])
fig.clip('Thrown', 1.4, [
    (0, pose(head=10)),
    (.3, pose(roll=40, head=-10, legs={'FL': -30, 'FR': 20, 'BL': 30, 'BR': -20}, at=(0, -.1, .15))),
    (.6, pose(roll=90, head=10, legs={'FL': -40, 'FR': -20, 'BL': 40, 'BR': 20}, at=(0, -.2, .22))),
    (1, pose(roll=86, head=14, legs={'FL': -20, 'FR': -10, 'BL': 20, 'BR': 10}, at=(0, -.2, .2))),
])
fig.clip('Death', 1.8, [
    (0, pose(head=10)),
    (.3, pose(lean=6, head=20, legs={'FL': -20, 'FR': -20, 'BL': 20, 'BR': 20}, at=(0, 0, -.05))),
    (.7, pose(lean=4, head=30, roll=10, legs={'FL': -60, 'FR': -60, 'BL': 60, 'BR': 60}, at=(0, 0, -.15))),
    (1, pose(lean=4, head=34, roll=14, legs={'FL': -70, 'FR': -70, 'BL': 70, 'BR': 70}, at=(0, 0, -.18))),
])

fig.write(OUT, 'tusker', {'tall': 1.6, 'long': 2.0}, texture=64, quality=92, quantize=True)   # no custom marks to lose
