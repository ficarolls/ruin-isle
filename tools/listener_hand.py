"""Builds public/listener.glb: the Listener, the blind crystal beast of the cave, made whole here in Blender after the
accepted picture guardian-3 (no scan: her forms are clean and hard, and every plate must lift, open, break off and
fall on its own).

Runs inside Blender 5.1, without a window:

  blender -b -P tools/listener.py -- public/listener.glb
  LISTENER_STAGE=shape ... writes only the still body, for looks

What she is, in metres (she looks down +X, her left is +Y, z up, her feet on z = 0), about 9 m long and 5 m high at
the back:
- a dark soft core under eight overlapping back plates, each closed, each on its own bone (Plate1 at the front .. 8),
  thick rims lighter at the edge, highest over the third; violet cracks on them as thin raised seams (`_sick`: the
  game glows them violet, then gold);
- her head carried low and forward under a brow plate: a pale shield face with no eyes, tilted down; round it five
  petals (Petal1..5) that open like a flower to a sound;
- six legs, three a side: a big shoulder cap, a thigh, a shin with two rings, a foot of three toes;
- two great ears of glass on stalks, three bones each (EarL1..3, EarR1..3): a raised net of veins round panes of pink,
  blue and violet (the panes are the material `Glass`: painted, no transmission, the game adds a slow shimmer). They
  are her eyes: they turn, tremble, fold flat in fear, spread to the sun;
- crystals growing out of plates 2-6 in the picture's rhythm (`Glass` too), each over a closed stump of stone.
Two materials: `Props` (plain vertex colours) and `Glass`.
"""
import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT = ARGS[0]
STAGE = os.environ.get('LISTENER_STAGE', 'all')

CORE = (.13, .11, .19)
PLATE = (.31, .29, .45)
RIM = (.52, .50, .68)
UNDER = (.20, .18, .30)
FACE = (.80, .77, .86)
PETAL = (.62, .59, .74)
LEG = (.30, .28, .43)
CRACK = (.40, .22, .62)
VEIN = (.70, .67, .80)
PANES = [(.95, .62, .86), (.55, .82, .96), (.72, .58, .96)]
CRYSTAL = [(.96, .66, .90), (.60, .86, .96)]
STUMP = (.40, .38, .52)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rng = np.random.default_rng(3)


class Build:
    """One bmesh: closed parts, each with a vertex colour, a bone name, and the glow and piece marks."""

    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.color.new('Col')
        self.layers = {n: self.bm.verts.layers.float.new(n) for n in ('_sick', '_piece', '_glass')}
        self.bones = {}                                  # vert index -> bone name

    def tag(self, verts, colour, bone, sick=0.0, piece=0, glass=0.0):
        for v in verts:
            v[self.layers['_sick']], v[self.layers['_piece']], v[self.layers['_glass']] = sick, piece, glass
            self.bones[v] = bone
        for f in {f for v in verts for f in v.link_faces}:
            for loop in f.loops:
                if loop.vert in verts:
                    loop[self.col] = (*colour, 1)

    def grid(self, rows, closed_u=False, cap=True):
        """Faces through rows of points (each row the same length): a strip, or a tube when closed_u."""
        vs = [[self.bm.verts.new(p) for p in row] for row in rows]
        n = len(vs[0])
        for a, b in zip(vs, vs[1:]):
            for i in range(n if closed_u else n - 1):
                j = (i + 1) % n
                self.bm.faces.new((a[i], a[j], b[j], b[i]))
        if closed_u and cap:
            self.bm.faces.new(list(reversed(vs[0])))
            self.bm.faces.new(vs[-1])
        return [v for row in vs for v in row]


B = Build()


def ring(c, rx, ry, n, axis='z', twist=0.0):
    c = Vector(c)
    pts = []
    for i in range(n):
        a = twist + 2 * math.pi * i / n
        if axis == 'z':
            pts.append(c + Vector((rx * math.cos(a), ry * math.sin(a), 0)))
        elif axis == 'x':
            pts.append(c + Vector((0, rx * math.cos(a), ry * math.sin(a))))
        else:
            pts.append(c + Vector((rx * math.cos(a), 0, ry * math.sin(a))))
    return pts


def blob(c, r, n=10, m=7, squash=(1, 1, 1)):
    """A closed rounded body (a UV sphere, scaled)."""
    rows = []
    for j in range(1, m):
        t = math.pi * j / m
        rows.append([Vector(c) + Vector((r * squash[0] * math.sin(t) * math.cos(2 * math.pi * i / n),
                                         r * squash[1] * math.sin(t) * math.sin(2 * math.pi * i / n), r * squash[2] * math.cos(t)))
                     for i in range(n)])
    rows.reverse()
    vs = B.grid(rows, closed_u=True, cap=False)
    bottom, top = B.bm.verts.new(Vector(c) - Vector((0, 0, r * squash[2]))), B.bm.verts.new(Vector(c) + Vector((0, 0, r * squash[2])))
    first, last = vs[:n], vs[-n:]
    for i in range(n):
        B.bm.faces.new((first[(i + 1) % n], first[i], bottom))
        B.bm.faces.new((last[i], last[(i + 1) % n], top))
    return vs + [bottom, top]


def tube(path, radii, n=8):
    rows = []
    for i, p in enumerate(path):
        ahead = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        a = ahead.cross(Vector((0, 0, 1)) if abs(ahead.z) < .9 else Vector((1, 0, 0))).normalized()
        b = ahead.cross(a)
        r = radii[i]
        rows.append([p + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * r for k in range(n)])
    return B.grid(rows, closed_u=True)


# --- her silhouette: the back's height along her length (traced from guardian-3) ------------------------------------
def back_height(x):
    """Top of the back plates over x (metres): high shoulders, the highest over plate 3, down to a lower rump."""
    pts = [(-4.6, 2.4), (-3.9, 3.5), (-2.6, 4.3), (-1.0, 4.85), (.6, 5.15), (1.8, 5.1), (2.8, 4.6), (3.5, 3.9)]
    xs, zs = zip(*pts)
    return float(np.interp(x, xs, zs))


def half_width(x):
    return float(np.interp(x, (-4.6, -3.5, -1, 1.5, 3.0, 3.6), (1.6, 2.3, 2.6, 2.6, 2.2, 1.7)))


BELLY = 1.75                                             # the underside's height: a gap of air under her


def shell_point(x, a, out=0.0):
    """A point of the back's shell at length x and angle a (0 on top, +/-pi/2 at the sides, past it under)."""
    top, w = back_height(x), half_width(x)
    zc = (top + BELLY) / 2 + .3
    rz = top - zc
    return Vector((x, (w + out) * math.sin(a), zc + (rz + out) * math.cos(a)))


# --- the core ---------------------------------------------------------------------------------------------------------
core_rows = []
for x in np.linspace(-4.5, 3.6, 12):
    core_rows.append([shell_point(x, a, -.25) for a in np.linspace(-math.pi, math.pi, 16, endpoint=False)])
core = B.grid(core_rows, closed_u=True)
B.tag(core, CORE, 'Body')

# --- eight back plates --------------------------------------------------------------------------------------------------
# Each plate is one closed solid: for every angle across her back a closed loop through its thickness (outer surface
# from its back edge to its front edge, inner surface back again), joined along the angle and capped at both ends.
PLATES = []
edges = np.linspace(3.5, -4.6, 9)
for k in range(8):
    front, back = edges[k] + .35, edges[k + 1] - .1     # each overlaps the next
    sweep = math.radians(122 - 5 * abs(k - 2.5))
    xs = np.linspace(back, front, 6)
    rows = []
    for a in np.linspace(-sweep, sweep, 13):
        lift = [.16 * (x - back) / (front - back) for x in xs]   # its front edge stands proud of the plate before it
        lift = [l + .28 * ((x - back) / (front - back)) ** 3 for x, l in zip(xs, lift)]   # a thick rolled front rim
        loop = [shell_point(x, a, .14 + l) for x, l in zip(xs, lift)] + [shell_point(x, a, -.14 + l * .6) for x, l in zip(reversed(xs), reversed(lift))]
        rows.append(loop)
    vs = B.grid(rows, closed_u=True)
    PLATES.append((k, front, back, sweep))
    B.tag(vs, PLATE, f'Plate{k + 1}')
    rim = [v for v in vs if abs(v.co.x - front) < .12 or v.co.z < BELLY + 1.2]
    B.tag(rim, RIM, f'Plate{k + 1}')
    # violet cracks: two thin raised seams across it
    for c in range(2):
        a0 = rng.uniform(-sweep * .6, sweep * .6)
        x0 = rng.uniform(back + .3, front - .3)
        path = [shell_point(x0 + .22 * t, a0 + .3 * t * (1 if c else -1), .16 + .16 * (x0 + .22 * t - back) / (front - back)) for t in np.linspace(-1, 1, 5)]
        seam = tube(path, [.03, .04, .04, .04, .03], n=4)
        B.tag(seam, CRACK, f'Plate{k + 1}', sick=1.0)

# --- head, brow plate, face, petals -------------------------------------------------------------------------------------
HEAD_C = Vector((4.15, 0, 2.55))                         # low and forward
head = blob(HEAD_C, 1.25, 14, 8, squash=(1.0, 1.2, 1.0))
B.tag(head, CORE, 'Head')
brow_rows = []
for a in np.linspace(-math.radians(95), math.radians(95), 11):
    loop = []
    for t in np.linspace(0, 1, 5):
        x = 3.2 + 1.5 * t
        z = 3.55 - .55 * t * t
        r = 1.45 - .2 * t
        loop.append(Vector((x, r * math.sin(a), z - 1.15 * (1 - math.cos(a)) + .15)))
    loop += [p - Vector((0, 0, .28)) for p in reversed(loop)]
    brow_rows.append(loop)
brow = B.grid(brow_rows, closed_u=True)
B.tag(brow, PLATE, 'Head')
B.tag([v for v in brow if v.co.x > 4.5], RIM, 'Head')
# The face: a pale shield, heart-shaped, domed, tilted down and forward, no eyes.
FACE_C, FACE_N = HEAD_C + Vector((1.05, 0, -.45)), Vector((1, 0, -.4)).normalized()
fy = Vector((0, 1, 0))
fz = FACE_N.cross(fy).normalized() * -1


def heart(t, s=1.0):
    """A heart's outline (point down), t 0..1 round it, in the face's plane: (across, up)."""
    a = 2 * math.pi * t
    x = 16 * math.sin(a) ** 3
    y = 13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)
    return x / 17 * .95 * s, (y + 2) / 17 * 1.0 * s


face_rows = []
for k, (scale, dome) in enumerate(((1.5, 0), (1.15, .25), (.7, .38), (.28, .44))):
    face_rows.append([FACE_C + fy * heart(t, scale)[0] + fz * heart(t, scale)[1] + FACE_N * dome for t in np.linspace(0, 1, 20, endpoint=False)])
face = B.grid(face_rows, closed_u=True)
B.tag(face, FACE, 'Head')
# Five petals round the face, closed now (they open on Petal bones).
PETALS = []
for i in range(5):
    t = (i + .5) / 5
    across, up = heart(t, 1.5)
    base = FACE_C + fy * across + fz * up - FACE_N * .12
    outdir = (fy * across + fz * up).normalized()
    rows = []
    for j, (r, h) in enumerate(((.42, 0), (.5, .35), (.36, .7), (.08, .95))):
        c = base + outdir * h * .55 + FACE_N * (.22 - .12 * j)
        side = outdir.cross(FACE_N).normalized()
        rows.append([c + side * r * math.cos(a) + FACE_N * .09 * math.sin(a) for a in np.linspace(0, 2 * math.pi, 8, endpoint=False)])
    vs = B.grid(rows, closed_u=True)
    B.tag(vs, PETAL, f'Petal{i + 1}')
    PETALS.append((base, outdir))

# --- six legs ---------------------------------------------------------------------------------------------------------
# Short, thick and armoured, like a woodlouse's: a big shoulder cap, the thigh splayed out and down, a straight shin
# of stacked rings, a broad soft paw of three toes set flat on the ground.
LEGS = {}
for k, x in enumerate((2.3, 0.0, -2.4)):
    for side, name in ((1, 'L'), (-1, 'R')):
        leg = f'{"FMH"[k]}{name}'
        lean = .35 * (1 - k)                             # front legs reach ahead, hind legs back
        hip = Vector((x, side * (half_width(x) - .5), 2.5))
        knee = Vector((x + lean * .6, side * (half_width(x) + .75), 1.75))
        ankle = Vector((x + lean, side * (half_width(x) + 1.05), .55))
        cap = blob(hip + Vector((0, side * .65, .35)), 1.0, 14, 8, squash=(1.0, .95, .78))
        B.tag(cap, PLATE, f'Thigh{leg}')
        B.tag([v for v in cap if v.co.z < hip.z + .1], RIM, f'Thigh{leg}')
        thigh = tube([hip, hip.lerp(knee, .5), knee], [.78, .74, .68], n=12)
        B.tag(thigh, LEG, f'Thigh{leg}')
        kcap = blob(knee + Vector((0, side * .12, .05)), .74, 12, 7, squash=(1.0, 1.0, .8))
        B.tag(kcap, PLATE, f'Shin{leg}')
        B.tag([v for v in kcap if v.co.z < knee.z - .1], RIM, f'Shin{leg}')
        shin = tube([knee, knee.lerp(ankle, .5), ankle], [.6, .56, .55], n=12)
        B.tag(shin, LEG, f'Shin{leg}')
        d = (ankle - knee).normalized()
        for t in (.3, .65):                              # two rings: the lower edges of stacked shin plates
            c = knee.lerp(ankle, t)
            rr = tube([c - d * .12, c, c + d * .1], [.6, .68, .64], n=12)
            B.tag(rr, RIM, f'Shin{leg}')
        fwd = Vector((1 if k < 2 else .6, side * .5, 0)).normalized()
        paw = blob(ankle + Vector((0, 0, -.2)) + fwd * .2, .72, 12, 6, squash=(1.15, 1.05, .5))
        B.tag(paw, LEG, f'Foot{leg}')
        B.tag([v for v in paw if v.co.z < .2], UNDER, f'Foot{leg}')
        for toe in (-1, 0, 1):                           # three round toes on the paw's front edge
            tdir = Vector((fwd.x * math.cos(toe * .6) - fwd.y * math.sin(toe * .6), fwd.x * math.sin(toe * .6) + fwd.y * math.cos(toe * .6), 0))
            t0 = blob(ankle + tdir * .75 + Vector((0, 0, -.33)), .27, 8, 5, squash=(1.1, 1.0, .75))
            B.tag(t0, RIM, f'Foot{leg}')
        LEGS[leg] = (hip, knee, ankle)

# --- the ears of glass ---------------------------------------------------------------------------------------------------
EARS = {}
for side, name in ((1, 'L'), (-1, 'R')):
    root = HEAD_C + Vector((-.5, side * .75, .95))
    p1 = root + Vector((-.25, side * .35, 1.2))
    p2 = p1 + Vector((-.35, side * .55, 1.1))
    stalk = tube([root, root.lerp(p1, .5), p1, p1.lerp(p2, .5), p2], [.22, .2, .17, .15, .14], n=8)
    B.tag(stalk, VEIN, f'Ear{name}1')
    B.tag([v for v in stalk if (v.co - root).length > (p1 - root).length * .9], VEIN, f'Ear{name}2')
    # The fan: a broad rounded ear, its plane facing ahead and a little out; veins radiate from its foot.
    up = (p2 - p1).normalized()
    out = Vector((0, side, 0))
    across = (up.cross(Vector((1, 0, 0))) * side).normalized()
    across = (across * .6 + out * .4).normalized()
    normal = up.cross(across).normalized()
    def fan_point(t, r):
        """t across the wing (-1..1), r up its length (0..1): a butterfly's wing, narrow at its foot, broad and round
        at the top."""
        top = 1.6 * math.sqrt(max(0.0, 1 - ((r - .62) / .38) ** 2))
        width = top if r > .3 else .14 + (r / .3) * (1.6 * math.sqrt(1 - (.32 / .38) ** 2) - .14)
        return p2 + up * (r * 3.4) + across * (t * width) + normal * (.3 * math.sin(math.pi * r) * (1 - t * t))
    FORK = .45                                           # where the two side ribs fork
    def branch(t0, t1):
        return lambda r: t0 if r <= FORK else t0 + (t1 - t0) * min(1.0, (r - FORK) / (.99 - FORK))
    lower = [branch(t, t) for t in (-1, -.5, 0, .5, 1)]
    upper = [branch(-1, -1), branch(-.5, -.67), branch(-.5, -.33), branch(0, 0), branch(.5, .33), branch(.5, .67), branch(1, 1)]
    panes = [(lower[i], lower[i + 1], .02, FORK) for i in range(4)] + [(upper[i], upper[i + 1], FORK, .99) for i in range(6)]
    # Panes between the veins, each a thin plate of its own colour (pink, blue, violet), lit from inside in the game.
    for i, (tl, tr, r0, r1) in enumerate(panes):
        rows = []
        for r in np.linspace(r0 + .012, r1 - .012, 5):
            lo, hi = tl(r), tr(r)
            pad = min(.02, (hi - lo) * .2)
            rows.append([fan_point(t, r) for t in np.linspace(lo + pad, hi - pad, 4)])
        front = [[p + normal * .025 for p in row] for row in rows]
        back = [[p - normal * .025 for p in row] for row in rows]
        vs = B.grid([f + list(reversed(b)) for f, b in zip(front, back)], closed_u=True)
        B.tag(vs, PANES[i % 3], f'Ear{name}3', glass=1.0)
    # The raised net of veins: a straight middle rib, two side ribs that fork, an arc at the fork, a thick pale rim.
    for f in upper[1:-1]:
        path = [fan_point(f(r), r) for r in np.linspace(0, .99, 9)]
        B.tag(tube(path, list(np.linspace(.1, .045, 9)), n=5), VEIN, f'Ear{name}3')
    path = [fan_point(t, FORK) for t in np.linspace(-1, 1, 11)]
    B.tag(tube(path, [.05] * 11, n=5), VEIN, f'Ear{name}3')
    rim_path = [fan_point(-1, r) for r in np.linspace(0, .97, 12)] + [fan_point(t, 1.0 - .03 * (1 - t * t)) for t in np.linspace(-.6, .6, 5)] + [fan_point(1, r) for r in np.linspace(.97, 0, 12)]
    B.tag(tube(rim_path, [.12] * len(rim_path), n=6), VEIN, f'Ear{name}3')
    EARS[name] = (root, p1, p2, up)

# --- crystals on the back --------------------------------------------------------------------------------------------
# The picture's rhythm: a tall pair over plates 3-4, smaller ones stepping down to the rump and up front.
# Two clusters, as in the picture: the tallest over the third plate, a smaller one over the sixth; each crystal leans out.
CRYSTALS = [(2, 0, 2.6), (2, .3, 1.7), (2, -.3, 1.5), (2, .12, 1.0), (3, -.15, 1.1),
            (5, .05, 1.4), (5, -.28, .95), (5, .3, .8)]
for n, (k, a, tall) in enumerate(CRYSTALS):
    _, front, back, _ = PLATES[k]
    x = (front + back) / 2 + rng.normal(0, .3)
    base = shell_point(x, a, .2)
    up = (base - shell_point(x, a, -1)).normalized().lerp(Vector((0, 0, 1)), .35).normalized()   # leaning out
    r = .18 + .1 * tall / 2.4
    stump = tube([base - up * .25, base + up * .12], [r * 1.08, r * 1.05], n=6)
    B.tag(stump, STUMP, f'Plate{k + 1}', piece=-(n + 1))
    body = [base + up * .12, base + up * tall * .8]
    rows = [ring(p, r, r, 6, 'z') for p in body]
    # orient the rings perpendicular to up
    rot = Vector((0, 0, 1)).rotation_difference(up).to_matrix()
    rows = [[p0 + rot @ (q - p0) for q in ring_pts] for p0, ring_pts in zip(body, rows)]
    vs = B.grid(rows, closed_u=True, cap=False)
    tip = B.bm.verts.new(base + up * tall)
    bottom = vs[:6]
    top_ring = vs[-6:]
    for i in range(6):
        B.bm.faces.new((top_ring[i], top_ring[(i + 1) % 6], tip))
    B.bm.faces.new(list(reversed(bottom)))
    B.tag(vs + [tip], CRYSTAL[n % 2], f'Plate{k + 1}', piece=n + 1, glass=1.0)

bmesh.ops.recalc_face_normals(B.bm, faces=B.bm.faces)
bmesh.ops.triangulate(B.bm, faces=B.bm.faces)
print('TRIANGLES', len(B.bm.faces))
me = bpy.data.meshes.new('Listener')
B.bm.to_mesh(me)
body = bpy.data.objects.new('ListenerBody', me)
scene.collection.objects.link(body)


def material(name, glass=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    node = m.node_tree.nodes.new('ShaderNodeVertexColor')
    node.layer_name = 'Col'
    bsdf = m.node_tree.nodes['Principled BSDF']
    m.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
    if glass:
        m.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = .6
    return m


me.materials.append(material('Props'))
me.materials.append(material('Glass', True))
glass = np.array([d.value for d in me.attributes['_glass'].data])
for poly in me.polygons:
    poly.material_index = int(glass[poly.vertices[0]] > .5)
    poly.use_smooth = not glass[poly.vertices[0]] > .5
if STAGE == 'shape':
    for o in bpy.data.objects:
        o.select_set(o.type == 'MESH')
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
    print('WROTE shape', OUT)
    sys.exit(0)
