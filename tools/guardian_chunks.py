"""The guardian's breakable stone chunks: every body piece of guardian_body cut into 2-4 closed chunks.

OUT: one glb (no skin, no textures, no animation) under one root node `guardian_chunks`:
- a node per chunk, named `chunk_<piece>_<n>` (n from 0), holding the extras; its one child `chunk_<piece>_<n>_mesh`
  holds the mesh (named like the chunk) with one material `guardian_stone` (no images: the game puts the colossus maps
  it already loads on it). The child exists because Meshopt's quantization writes its own scale and offset on the node
  that holds a mesh: the chunk node's matrix stays exactly the bone's.
- each chunk node's matrix is its bone's REST world matrix in the guardian file (rig scale included), and its points
  are in that bone's space (the skin's inverse bind matrix times the body's points; with KHR_mesh_quantization the
  dequantization sits in the inverse bind matrices, so this still holds). `chunk.matrix = bone.matrixWorld` puts the
  chunk exactly where its piece is drawn in any pose; then throw it.
- 27 pieces (_PIECE order of the motion body): the 25 old ones, then mantle_out_l (25, the outer left shoulder plate on
  LeftArm) and mantle_out_r (26, on RightArm), group "break", 2 chunks each. Their open rims (where the motion lane split
  each mantle plate in two overlapping parts) are closed with dark cut caps before cutting.
- extras: {piece, piece_index, bone (glTF joint name, e.g. mixamorig:LeftLeg), chunk (n), chunks (count in the piece),
  group ("break": a breakable plate, shown off in the fight; "end": only for the end scene), centre (chunk centroid,
  bone space), outward (unit vector, bone space: from the piece's centroid to the chunk's, pushed away from the bone
  line; throw it this way), volume (bone-space units^3), triangles}.
- attributes: POSITION, NORMAL, TEXCOORD_0, COLOR_0 (vec4): outer faces keep the body's UVs and colours (RGB of the
  body's nearest point); inner (cut) faces are rough dark stone, R .35, G .12, B 0, with a thin lip B 1 along the edge
  where they meet the outer skin; their UVs point at the body's own flat cap texel. A = piece index / 32.
  Normals are split like carved stone, not smoothed: around each point faces share a normal only within a smoothing
  group (skin facets meeting under SHARP degrees, cut facets under INNER_SHARP), never across the skin/cut seam.
The head is cut first above the brow: its crown chunks are group "break", the face below is one "end" chunk.

HOW: Blender 5.1 has no Cell Fracture (no add-on in 5.1), so: the piece is voxel-remeshed (VOXEL; the source pieces
cross themselves and overlap their joint balls, which no boolean reads), thinned back to PRE of its triangles, its
colours, normals and UVs carried over from the nearest point of the body; then cut by jagged closed half-space cutters
(a noisy grid, cells CUT_SCALE larger than the first build, its skirt and floor) with Manifold booleans (Exact if that
fails), the largest chunk again until the count is met; touching fragments stay one chunk, under SLIVER of the piece
they join their nearest chunk. Each chunk is thinned by the first of RATIOS whose estimated packed size meets SIZE_GOAL,
its seam simplified, the lip inset; a step that would open the chunk, or throw a point off it, is skipped. A triangle
laid twice back to back where the cut's faces meet at a sliver (a fin: it made chunk_mantle_back_3 a 10 m spike) is
dropped before thinning. Every chunk is checked closed and manifold (the build prints any that is not), and on its
stone: a chunk with a point more than REACH outside its source piece's box (bone rest) or an edge longer than that
box's diagonal stops the build before anything is written. The build takes 6-8 minutes; it writes guardian-chunks-raw.json beside
the glb (every chunk's extras and checks).

Rebuild (absolute folders). --source defaults to public/guardian-body.glb when it exists, else public/guardian.glb; a
Meshopt-packed source is decoded first (gltf-transform copy, `<out>-source.glb`). The 2026-12-24 cut used
.local/guardian/guardian-motion-50c564.glb (the motion lane's body at 50c56425):
  W=C:/Users/ficac/.t3/worktrees/ruin-isle/game-vigil-duels-fd4e51afe527e4eb; B="C:/Program Files/Blender Foundation/Blender 5.1/blender.exe"
  $B -b --factory-startup --python-exit-code 1 -P $W/tools/guardian_chunks.py -- build $W/.local/guardian/chunks2/guardian-chunks-raw.glb --source $W/.local/guardian/guardian-motion-50c564.glb
  npx -y @gltf-transform/cli@4.5.1 meshopt --level high $W/.local/guardian/chunks2/guardian-chunks-raw.glb $W/public/guardian-chunks.glb
  $B -b --factory-startup --python-exit-code 1 -P $W/tools/guardian_chunks.py -- sheet $W/.local/guardian/chunks2/guardian-chunks-raw.glb $W/.local/guardian/chunks2/guardian-chunks-raw-source.glb $W/.local/guardian/chunks2 $W/.local/guardian/guardian-colossus-16k.glb
  (sheet: chunks, body glb, folder, and a glb holding the colossus maps when the body has none; the UVs are the same)
The sheet (chunks-sheet.png, 1280x720): the body itself (its glb imported, rest pose), the chunks whole in the same
shot, then exploded (each chunk pushed along `outward`) front three-quarter and back three-quarter.
"""
import json
from collections import Counter
import math
import random
import struct
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

ARGS = sys.argv[sys.argv.index('--') + 1:]
T0 = time.time()
PIECES = ['head', 'chest', 'belly', 'hips', 'mantle_back', 'mantle_l', 'mantle_r', 'arm_l', 'forearm_l', 'hand_l',
          'arm_r', 'forearm_r', 'hand_r', 'robe_front_l', 'robe_side_l', 'robe_back_l', 'robe_front_r', 'robe_side_r',
          'robe_back_r', 'thigh_l', 'shin_l', 'foot_l', 'thigh_r', 'shin_r', 'foot_r', 'mantle_out_l', 'mantle_out_r']
BREAK = {'shin_l', 'shin_r', 'thigh_l', 'thigh_r', 'forearm_l', 'forearm_r', 'mantle_l', 'mantle_r', 'mantle_back',
         'chest', 'head', 'mantle_out_l', 'mantle_out_r'}
TWO = {'mantle_out_l', 'mantle_out_r'}     # the outer shoulder plates on the upper arms: two chunks each
DARK, TINT = .35, .12
SLIVER = .04          # islands under this share of the piece's volume join a neighbour
TRI_LIMIT = 25000
SIZE_GOAL = int(__import__('os').environ.get('SIZE_GOAL', 325000))   # bytes the packed file aims under (limit 360 KB)
CUT_SCALE = float(__import__('os').environ.get('CUT_SCALE', 1.6))     # cutter cells this much larger: fewer cut facets
SHARP = float(__import__('os').environ.get('SHARP', 40))   # degrees: skin facets further apart than this get a hard edge
LIP = .035            # width of the glowing lip on a cut face (bone-space units, ~3 cm in the game)


def say(*a):
    print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


# ---------------------------------------------------------------- glb in

COMP = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8, 5122: np.int16, 5120: np.int8}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    data = open(path, 'rb').read()
    n = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20 + n])
    off = 20 + n
    blen = struct.unpack_from('<I', data, off)[0]
    return gltf, data[off + 8:off + 8 + blen]


def accessor(gltf, binary, i):
    a = gltf['accessors'][i]
    bv = gltf['bufferViews'][a['bufferView']]
    dt = np.dtype(COMP[a['componentType']])
    w = WIDTH[a['type']]
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride', dt.itemsize * w)
    raw = np.frombuffer(binary, dtype=np.uint8, count=stride * (a['count'] - 1) + dt.itemsize * w, offset=start)
    rows = np.lib.stride_tricks.as_strided(raw, shape=(a['count'], dt.itemsize * w), strides=(stride, 1))
    out = np.ascontiguousarray(rows).view(dt).reshape(a['count'], w).astype(np.float64)
    if a.get('normalized'):
        out /= float(np.iinfo(dt).max)
    return out


def node_matrix(node):
    if 'matrix' in node:
        return np.array(node['matrix'], dtype=np.float64).reshape(4, 4).T
    t = node.get('translation', [0, 0, 0])
    x, y, z, w = node.get('rotation', [0, 0, 0, 1])
    s = node.get('scale', [1, 1, 1])
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m = np.eye(4)
    m[:3, :3] = r * np.array(s)
    m[:3, 3] = t
    return m


def world_matrices(gltf):
    parent = {}
    for i, n in enumerate(gltf['nodes']):
        for c in n.get('children', []):
            parent[c] = i
    cache = {}

    def world(i):
        if i not in cache:
            m = node_matrix(gltf['nodes'][i])
            cache[i] = world(parent[i]) @ m if i in parent else m
        return cache[i]
    return [world(i) for i in range(len(gltf['nodes']))]


def load_body(path):
    """Per piece: bone name, bone rest world matrix (glTF), and corner arrays in bone space."""
    gltf, binary = read_glb(path)
    body = next(n for n in gltf['nodes'] if n.get('name') == 'guardian_body')
    prim = gltf['meshes'][body['mesh']]['primitives'][0]
    at = prim['attributes']
    get = lambda k: accessor(gltf, binary, at[k])
    pos, nor, uv, col, piece, joints = get('POSITION'), get('NORMAL'), get('TEXCOORD_0'), get('COLOR_0'), \
        get('_PIECE')[:, 0], get('JOINTS_0')[:, 0]
    if col.shape[1] == 3:                         # the motion body's colours are RGB only
        col = np.c_[col, np.ones(len(col))]
    idx = accessor(gltf, binary, prim['indices'])[:, 0].astype(np.int64).reshape(-1, 3)
    skin = gltf['skins'][body['skin']]
    ibm = accessor(gltf, binary, skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    worlds = world_matrices(gltf)
    # bind = rest: every joint's rest world times its inverse bind is the same matrix (identity, or the dequantization
    # of KHR_mesh_quantization, which gltf-transform puts into the inverse bind matrices of a skinned mesh)
    prods = [worlds[j] @ ibm[k] for k, j in enumerate(skin['joints'])]
    err = max(np.abs(p - prods[0]).max() for p in prods)
    say(f'body {len(pos)} points {len(idx)} triangles; bind = rest within {err:.2e} (scale {np.linalg.norm(prods[0][:3, 0]):.4f})')
    assert err < 1e-3, 'bind pose is not the rest pose'
    # the flat texel the body's own caps use (corners with B = 1)
    lip = col[:, 2] > .3
    flat_uv = tuple(np.median(uv[lip], axis=0)) if lip.any() else (0.0, 0.0)
    pieces = {}
    tri_piece = np.rint(piece[idx[:, 0]]).astype(int)
    for p, name in enumerate(PIECES):
        tris = idx[tri_piece == p]
        if not len(tris):
            say('MISSING piece', name)
            continue
        js = set(joints[tris.ravel()].astype(int).tolist())
        assert len(js) == 1, (name, js)
        k = js.pop()
        jnode = skin['joints'][k]
        m = ibm[k]
        corners = tris.ravel()
        p4 = np.c_[pos[corners], np.ones(len(corners))] @ m.T
        rot = m[:3, :3]
        n3 = nor[corners] @ np.linalg.inv(rot)      # normals by the inverse transpose (row vectors)
        n3 /= np.linalg.norm(n3, axis=1, keepdims=True) + 1e-12
        pieces[name] = dict(index=p, bone=gltf['nodes'][jnode]['name'], rest=worlds[jnode], pos=p4[:, :3],
                            nor=n3, uv=uv[corners], col=col[corners], ntri=len(tris))
    return pieces, flat_uv, gltf, binary


# ---------------------------------------------------------------- mesh in Blender

def piece_mesh(name, d):
    """Welded Blender mesh of one piece, with corner attributes Color, onorm, UV and face attribute inner = 0."""
    keys, verts, vid = {}, [], []
    for p in d['pos']:
        k = tuple(np.round(p, 5))
        if k not in keys:
            keys[k] = len(verts)
            verts.append(p)
        vid.append(keys[k])
    vid = np.array(vid).reshape(-1, 3)
    keep = [i for i, t in enumerate(vid) if len(set(t)) == 3]
    seen, faces, corner_src = set(), [], []
    for i in keep:
        t = tuple(vid[i])
        s = tuple(sorted(t))
        if s in seen:
            continue
        seen.add(s)
        faces.append(t)
        corner_src.extend([3 * i, 3 * i + 1, 3 * i + 2])
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    cs = np.array(corner_src)
    put_corner(me, d['uv'][cs], d['col'][cs], d['nor'][cs])
    me.attributes.new('inner', 'INT', 'FACE')
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    edges = [e for e in bm.edges if e.is_boundary]
    if edges:
        # every open rim (the motion lane's split shoulder plates are open where the two parts overlap) gets a fan
        # cap around its middle, wound against the rim's face so the shell closes outward
        inner = bm.faces.layers.int.get('inner')
        left, new = set(edges), []
        while left:
            rim, stack = [], [left.pop()]
            while stack:
                e = stack.pop()
                rim.append(e)
                for v in e.verts:
                    for x in v.link_edges:
                        if x in left:
                            left.remove(x)
                            stack.append(x)
            ends = {v for e in rim for v in e.verts}
            mid = bm.verts.new(sum((v.co for v in ends), Vector()) / len(ends))
            for e in rim:
                l = e.link_loops[0]
                a, b = l.vert, l.link_loop_next.vert
                f = bm.faces.new((b, a, mid))
                f[inner] = 1
                new.append(f)
        uvl, col, onl = bm.loops.layers.uv.get('UVMap'), bm.loops.layers.float_color.get('Color'), \
            bm.loops.layers.float_vector.get('onorm')
        for f in new:
            f.normal_update()
            for l in f.loops:          # a cap is cut stone: dark, the body's flat texel
                l[uvl].uv = FLAT_UV
                l[col] = (DARK, TINT, 0, 1)
                l[onl] = f.normal
        say(f'  {name}: closed {len(edges)} open edges with {len(new)} faces')
    bm.to_mesh(me)
    bm.free()
    return me


def outward(me):
    """Turn a closed shell inside out if its volume is negative (an Exact boolean needs outward faces)."""
    bm = bmesh.new()
    bm.from_mesh(me)
    flipped = sum(1 for f in bm.faces)
    before = [f.normal.copy() for f in bm.faces]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    flipped = sum(1 for f, n in zip(bm.faces, before) if f.normal.dot(n) < 0)
    bm.to_mesh(me)
    bm.free()
    if flipped:
        say(f'    {me.name}: {flipped} faces turned outward')
    if volume_centre(me)[0] < 0:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
    return me


def decimate(me, ratio):
    if ratio >= .999:
        return me.copy()
    ob = obj_of(me.copy(), 'dec')
    mod = ob.modifiers.new('d', 'DECIMATE')
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    bpy.data.objects.remove(ob)
    return out


def put_corner(me, uv, col, nor):
    layer = me.uv_layers.new(name='UVMap')
    layer.data.foreach_set('uv', uv.astype(np.float32).ravel())
    c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    c.data.foreach_set('color', col.astype(np.float32).ravel())
    o = me.attributes.new('onorm', 'FLOAT_VECTOR', 'CORNER')
    o.data.foreach_set('vector', nor.astype(np.float32).ravel())


def obj_of(me, name=None):
    ob = bpy.data.objects.new(name or me.name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def volume_centre(me):
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    vol, c = 0.0, Vector()
    for f in bm.faces:
        a, b, cc = (v.co for v in f.verts)
        v6 = a.dot(b.cross(cc))
        vol += v6
        c += v6 * (a + b + cc) / 4
    bm.free()
    return vol / 6, (c / vol if abs(vol) > 1e-12 else Vector())


def manifold_bad(me):
    return count_bad(me)


def count_bad(me):
    bm = bmesh.new()
    bm.from_mesh(me)
    bad = sum(1 for e in bm.edges if not e.is_manifold)
    bm.free()
    return bad


def open_edges(me):
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bad = sum(1 for e in bm.edges if not e.is_manifold)
    bm.free()
    return bad


def cutter(origin, normal, radius, cell, amp, seed, flat_uv):
    """A closed half-space under a noisy grid through origin, normal pointing out of it (the 'inside' is below)."""
    n = Vector(normal).normalized()
    u = n.orthogonal().normalized()
    v = n.cross(u)
    steps = max(3, int(math.ceil(2 * radius / cell)))
    rng = random.Random(seed)
    off = Vector((rng.uniform(-50, 50), rng.uniform(-50, 50), rng.uniform(-50, 50)))
    verts = []
    for j in range(steps + 1):
        for i in range(steps + 1):
            a, b = -radius + 2 * radius * i / steps, -radius + 2 * radius * j / steps
            edge = i in (0, steps) or j in (0, steps)
            q = Vector((a, b, 0)) / (cell * 2.2) + off
            h = 0 if edge else amp * (noise.fractal(q, .6, 2.1, 3) * .8 + rng.uniform(-.35, .35))
            ja, jb = (0, 0) if edge else (rng.uniform(-.3, .3) * cell, rng.uniform(-.3, .3) * cell)
            verts.append(origin + u * (a + ja) + v * (b + jb) + n * h)
    g = lambda i, j: j * (steps + 1) + i
    faces = []
    for j in range(steps):
        for i in range(steps):
            # split each quad along a random diagonal: jagged facets
            a, b, c, d = g(i, j), g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)
            if rng.random() < .5:
                faces += [(a, b, c), (a, c, d)]
            else:
                faces += [(a, b, d), (b, c, d)]
    depth = 2 * radius
    base = len(verts)
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        verts.append(origin + u * (a * radius) + v * (b * radius) - n * depth)
    b0, b1, b2, b3 = base, base + 1, base + 2, base + 3
    s0 = [g(i, 0) for i in range(steps + 1)]                 # v = -r, u from -r to r
    s1 = [g(steps, j) for j in range(steps + 1)]             # u = +r
    s2 = [g(i, steps) for i in range(steps, -1, -1)]         # v = +r, u from r to -r
    s3 = [g(0, j) for j in range(steps, -1, -1)]             # u = -r
    faces.append(tuple(s0[::-1] + [b0, b1]))
    faces.append(tuple(s1[::-1] + [b1, b2]))
    faces.append(tuple(s2[::-1] + [b2, b3]))
    faces.append(tuple(s3[::-1] + [b3, b0]))
    faces.append((b0, b3, b2, b1))
    me = bpy.data.meshes.new('cutter')
    me.from_pydata([tuple(p) for p in verts], [], faces)
    me.update()
    # orientation: grid normals must point along +n
    me.validate()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    nc = len(me.loops)
    put_corner(me, np.tile(np.array(flat_uv), (nc, 1)), np.tile(np.array([DARK, TINT, 0, 0]), (nc, 1)),
               np.zeros((nc, 3)))
    inner = me.attributes.new('inner', 'INT', 'FACE')
    inner.data.foreach_set('value', np.ones(len(me.polygons), dtype=np.int32))
    me.update()
    return me


def boolean(me, cut_me, op, solver='MANIFOLD'):
    a = obj_of(me.copy(), 'a')
    c = obj_of(cut_me, 'c')
    c.hide_render = True
    mod = a.modifiers.new('b', 'BOOLEAN')
    mod.operation = op
    mod.solver = solver
    mod.object = c
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(a.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    bpy.data.objects.remove(a)
    bpy.data.objects.remove(c)
    return out


def islands(me):
    """Split a mesh into its connected parts (by shared vertices)."""
    bm = bmesh.new()
    bm.from_mesh(me)
    parts, seen = [], set()
    for f in bm.faces:
        if f.index in seen:
            continue
        stack, group = [f], []
        seen.add(f.index)
        while stack:
            g = stack.pop()
            group.append(g.index)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        stack.append(h)
        parts.append(set(group))
    bm.free()
    if len(parts) == 1:
        return [me]
    out = []
    for group in parts:
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in group], context='FACES')
        m = bpy.data.meshes.new(me.name)
        bm.to_mesh(m)
        bm.free()
        out.append(m)
    return out


def join(meshes, name):
    bm = bmesh.new()
    for m in meshes:
        bm.from_mesh(m)
    out = bpy.data.meshes.new(name)
    bm.to_mesh(out)
    bm.free()
    return out


def extent(me):
    pts = np.array([v.co[:] for v in me.vertices])
    c = pts.mean(axis=0)
    w, vec = np.linalg.eigh(np.cov((pts - c).T))
    proj = (pts - c) @ vec
    span = proj.max(axis=0) - proj.min(axis=0)
    return c, vec, span   # columns of vec: axes, ascending variance


CELL = (.3, .6, 5.0)    # cutter cell: min, max, piece size / this; scaled up by the budget loop


def bbox(me):
    pts = np.array([v.co[:] for v in me.vertices])
    return pts.min(axis=0), pts.max(axis=0)


def split_once(shells, origin, normal, size, seed, flat_uv, scale):
    """Cut a list of closed shells by one jagged cutter: (shells below the surface, shells above)."""
    r = size * .9 + .3
    cell = max(CELL[0], min(CELL[1], size / CELL[2])) * scale
    amp = cell * .45
    cm = cutter(Vector(origin), Vector(normal), r, cell, amp, seed, flat_uv)
    n = np.array(normal[:])
    below, above = [], []
    for sh in shells:
        d = np.array([v.co[:] for v in sh.vertices]) @ n - np.dot(np.array(origin[:]), n)
        if d.max() < -amp * 1.6:
            below.append(sh)
        elif d.min() > amp * 1.6:
            above.append(sh)
        else:
            v0 = abs(volume_centre(sh)[0])
            for solver in ('MANIFOLD', 'EXACT'):
                res = [boolean(sh, cm.copy(), op, solver) for op in ('INTERSECT', 'DIFFERENCE')]
                vs = [abs(volume_centre(m)[0]) if len(m.polygons) else 0 for m in res]
                bad = sum(count_bad(m) for m in res)
                if abs(sum(vs) - v0) < .02 * v0 and not bad:
                    break
                say(f'    {solver}: shell of {len(sh.polygons)} faces: parts {vs[0]:.3f} + {vs[1]:.3f} vs {v0:.3f}, '
                    f'{bad} bad edges')
            for m, side in zip(res, (below, above)):
                if len(m.polygons):
                    side.extend(f for f in islands(m) if abs(volume_centre(f)[0]) > 1e-4)
    bpy.data.meshes.remove(cm)
    return below, above


def box_mesh(lo, hi, flat_uv):
    me = bpy.data.meshes.new('box')
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector([l + (h - l) * (c + .5) for l, h, c in zip(lo, hi, v.co)])
    bm.to_mesh(me)
    bm.free()
    nc = len(me.loops)
    put_corner(me, np.tile(np.array(flat_uv), (nc, 1)), np.tile(np.array([DARK, TINT, 0, 0]), (nc, 1)),
               np.zeros((nc, 3)))
    a = me.attributes.new('inner', 'INT', 'FACE')
    a.data.foreach_set('value', np.ones(len(me.polygons), dtype=np.int32))
    return me


def transfer(dst, src):
    """Corner colours and normals of dst from the nearest triangle of src (sampled a little inside each corner's face);
    UVs from the triangle nearest the face's middle, so one face never spans two UV islands."""
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import barycentric_transform
    bm = bmesh.new()
    bm.from_mesh(src)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm)
    uvl, col, onl = bm.loops.layers.uv.get('UVMap'), bm.loops.layers.float_color.get('Color'), \
        bm.loops.layers.float_vector.get('onorm')
    uv_out, col_out, nor_out = [], [], []

    def weights(p, f, clamp):
        a, b, c = (l.vert.co for l in f.loops)
        v0, v1, v2 = b - a, c - a, p - a
        d00, d01, d11, d20, d21 = v0.dot(v0), v0.dot(v1), v1.dot(v1), v2.dot(v0), v2.dot(v1)
        den = d00 * d11 - d01 * d01
        if abs(den) < 1e-14:
            return Vector((1 / 3, 1 / 3, 1 / 3))
        y = (d11 * d20 - d01 * d21) / den
        z = (d00 * d21 - d01 * d20) / den
        w = Vector((1 - y - z, y, z))
        if clamp:
            w = Vector([max(0.0, x) for x in w])
            w /= max(1e-9, sum(w))
        return w

    # per point: colour, normal and UV of the nearest place on the body (shared by every corner of the point)
    vc, vn, vu = [], [], []
    for v in dst.vertices:
        loc, _, idx, _ = tree.find_nearest(v.co)
        f = bm.faces[idx]
        w = weights(loc, f, True)
        ls = f.loops
        vc.append(sum((Vector(ls[k][col]) * w[k] for k in range(3)), Vector((0, 0, 0, 0))))
        vn.append(sum((Vector(ls[k][onl]) * w[k] for k in range(3)), Vector((0, 0, 0))))
        vu.append(sum((ls[k][uvl].uv * w[k] for k in range(3)), Vector((0, 0))))
    # texel density of the body, to find faces whose points fell on two UV islands
    dens = []
    for f in bm.faces:
        l0, l1 = f.loops[0], f.loops[1]
        e = (l0.vert.co - l1.vert.co).length
        if e > 1e-6:
            dens.append((l0[uvl].uv - l1[uvl].uv).length / e)
    med = float(np.median(dens))
    seams = 0
    for poly in dst.polygons:
        vs = list(poly.vertices)
        over = any((vu[a] - vu[b]).length > 3 * med * (dst.vertices[a].co - dst.vertices[b].co).length + 1e-4
                   for a, b in zip(vs, vs[1:] + vs[:1]))
        if over:                                         # one island for the whole face, carried past its edge
            seams += 1
            home = bm.faces[tree.find_nearest(Vector(poly.center))[2]]
            hl = home.loops
        for li in poly.loop_indices:
            vi = dst.loops[li].vertex_index
            col_out.append(vc[vi])
            nor_out.append(vn[vi])
            if over:
                hw = weights(dst.vertices[vi].co, home, False)
                uv_out.append(sum((hl[k][uvl].uv * hw[k] for k in range(3)), Vector((0, 0))))
            else:
                uv_out.append(vu[vi])
    uv_out = [Vector((min(1, max(0, u.x)), min(1, max(0, u.y)))) for u in uv_out]
    bm.free()
    for name in ('UVMap',):
        if name in dst.uv_layers:
            dst.uv_layers.remove(dst.uv_layers[name])
    for name in ('Color', 'onorm', 'inner'):
        if name in dst.attributes:
            dst.attributes.remove(dst.attributes[name])
    put_corner(dst, np.array(uv_out), np.array(col_out), np.array(nor_out))
    dst.attributes.new('inner', 'INT', 'FACE')
    dst.update()
    return dst


VOXEL = .02


def crossings(me):
    """Pairs of triangles that cross (share no point but overlap): a shell with any is not a clean solid."""
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm, epsilon=0.0)
    n = 0
    for a, b in tree.overlap(tree):
        if a < b and not (set(bm.faces[a].verts) & set(bm.faces[b].verts)):
            n += 1
    bm.free()
    return n


def solid(me, target):
    """The piece as clean stone: a voxel remesh (overlapping shells become one, no crossing faces, closed), thinned by
    collapse to `target` triangles (more if the thinning makes faces cross), the body's corner data carried over."""
    ob = obj_of(me.copy(), 'remesh')
    rm = ob.modifiers.new('r', 'REMESH')
    rm.mode = 'VOXEL'
    rm.voxel_size = VOXEL
    rm.adaptivity = 0
    dg = bpy.context.evaluated_depsgraph_get()
    dense = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    bpy.data.objects.remove(ob)
    dense.attributes.new('inner', 'INT', 'FACE')
    dense_tris = sum(len(p.vertices) - 2 for p in dense.polygons)
    for grow in (1.0, 1.15, 1.3, 1.5, 1.75, 2.0):
        out = decimate(dense, min(1.0, grow * target / max(1, dense_tris)))
        x, bad = crossings(out), count_bad(out)
        if not x and not bad:
            break
    out = transfer(out, me)
    say(f'    remeshed {len(me.polygons)} faces -> {dense_tris} -> {len(out.polygons)} (crossings {x}, open {bad}), '
        f'volume {volume_centre(me)[0]:.3f} -> {volume_centre(out)[0]:.3f}')
    return out


def shells_volume(shells):
    return sum(abs(volume_centre(m)[0]) for m in shells)


def shells_centre(shells):
    tot, c = 0.0, Vector()
    for m in shells:
        v, cc = volume_centre(m)
        tot += abs(v)
        c += abs(v) * cc
    return c / tot if tot > 0 else Vector()


def fracture(name, me, count, rng, flat_uv, head_cut=None, scale=1.0, share=1.0):
    clean = solid(me, share * len(me.polygons))
    shells = [m for m in islands(clean) if abs(volume_centre(m)[0]) > 1e-4]     # drop flat scraps
    vol = shells_volume(shells)
    chunks = [shells]
    fixed = 0
    if head_cut is not None:
        origin, normal = head_cut
        _, _, span = extent(me)
        a, b = split_once(shells, origin, normal, float(span.max()), rng.randrange(1 << 30), flat_uv, scale)
        chunks = [a, b]          # a below the brow: the face, kept whole
        fixed = 1
    tries = 0
    while len(chunks) < count and tries < 16:
        tries += 1
        big = max(chunks[fixed:], key=shells_volume)
        c, vec, span = extent(join(big, 'tmp'))
        axis = Vector(vec[:, 2])
        tilt = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * .35
        normal = (axis + tilt).normalized()
        origin = Vector(c) + axis * rng.uniform(-.12, .12) * span[2]
        a, b = split_once(big, origin, normal, float(span.max()), rng.randrange(1 << 30), flat_uv, scale)
        if min(shells_volume(a), shells_volume(b)) < .14 * vol:
            say(f'  {name}: cut {tries} rejected', round(shells_volume(a) / vol, 3), round(shells_volume(b) / vol, 3),
                len(big), len(a), len(b))
            continue
        chunks.remove(big)
        chunks[fixed:] = chunks[fixed:] + [a, b]
    # a side can hold fragments far apart (a concave piece): cluster touching fragments, tiny clusters join a neighbour
    final = []
    for ci, frags in enumerate(chunks):
        boxes = [bbox(m) for m in frags]
        group = list(range(len(frags)))
        def root(i):
            while group[i] != i:
                i = group[i]
            return i
        for i in range(len(frags)):
            for j in range(i + 1, len(frags)):
                (lo1, hi1), (lo2, hi2) = boxes[i], boxes[j]
                if np.all(lo1 - .04 <= hi2) and np.all(lo2 - .04 <= hi1):
                    group[root(j)] = root(i)
        clusters = {}
        for i in range(len(frags)):
            clusters.setdefault(root(i), []).append(frags[i])
        cl = sorted(clusters.values(), key=shells_volume, reverse=True)
        keep = [c for c in cl if shells_volume(c) >= SLIVER * vol] or cl[:1]
        if ci < fixed:
            keep = [sum(cl, [])]
        start = len(final)
        final += [list(c) for c in keep]
        for c in cl:
            if any(c is k for k in keep) or ci < fixed:
                continue
            cc = shells_centre(c)
            near = min(range(start, len(final)), key=lambda k: (shells_centre(final[k]) - cc).length)
            final[near] += c
    while len(final) > max(count, 2):
        small = min(range(fixed, len(final)), key=lambda k: shells_volume(final[k]))
        cc = shells_centre(final[small])
        rest = [k for k in range(fixed, len(final)) if k != small]
        near = min(rest, key=lambda k: (shells_centre(final[k]) - cc).length)
        final[near] += final[small]
        del final[small]
    return [join(f, name) for f in final]


# ---------------------------------------------------------------- inner faces: lip and shading

SEAM = .22            # edges of the seam between skin and cut shorter than this are collapsed (fewer lip triangles)


def simplify_seam(bm, inner, passes=6):
    """Collapse short edges along the seam where the cut faces meet the skin, one per vertex a pass."""
    for _ in range(passes):
        seam = [e for e in bm.edges if e.is_manifold and len({f[inner] for f in e.link_faces}) == 2]
        seam = sorted((e for e in seam if e.calc_length() < SEAM), key=lambda e: e.calc_length())
        used, pick = set(), []
        for e in seam:
            a, b = e.verts
            if a in used or b in used:
                continue
            # keep it closed: the two ends may share only the two faces' third points
            shared = set(v for v in (set(x for f in a.link_faces for x in f.verts)) if v in
                         set(x for f in b.link_faces for x in f.verts)) - {a, b}
            if len(shared) > 2:
                continue
            used.update(a.link_edges[i].other_vert(a) for i in range(len(a.link_edges)))
            used.update(b.link_edges[i].other_vert(b) for i in range(len(b.link_edges)))
            used.update((a, b))
            pick.append(e)
        if not pick:
            break
        bmesh.ops.collapse(bm, edges=pick, uvs=True)


def bm_bad(bm):
    return sum(1 for e in bm.edges if not e.is_manifold)


def drop_twins(bm):
    """Delete triangles that share all three points with another (a back-to-back pair: a fin of no volume). Splitting a
    boolean's quads and n-gons can lay the same triangle twice where two faces meet at a sliver; the fin makes its edge
    non-manifold, and an inset across it shoots points metres away (chunk_mantle_back_3's 10 m spike)."""
    seen, twins = {}, []
    for f in bm.faces:
        k = frozenset(f.verts)
        if k in seen:
            twins += [f, seen.pop(k)]
        else:
            seen[k] = f
    if twins:
        bmesh.ops.delete(bm, geom=twins, context='FACES')
    return len(twins)


def bm_reach(bm):
    """The bounding box of a bmesh: a step that grows it has thrown points off the stone."""
    pts = np.array([v.co[:] for v in bm.verts])
    return pts.min(axis=0), pts.max(axis=0)


def tame(trial, reach, slack=.05):
    """The step kept every point on the chunk: its box grown by under `slack`, no edge longer than the box's diagonal."""
    lo, hi = bm_reach(trial)
    edge = max((e.calc_length() for e in trial.edges), default=0.0)
    return (np.all(lo >= reach[0] - slack) and np.all(hi <= reach[1] + slack)
            and edge <= np.linalg.norm(reach[1] - reach[0]) + slack)


INNER_SHARP = 30     # degrees: cut facets further apart than this get a hard edge (the game draws every cut facet flat)


def corner_normals(bm, inner):
    """Split normals like the body's: around each point the faces fall into smoothing groups, joined across an edge
    only if both are skin (or both cut) and meet at less than SHARP (INNER_SHARP for the cut); never across the seam.
    A corner's normal is its group's area-weighted face normal. Returns {(face index, point index): normal}."""
    bm.faces.index_update()
    bm.verts.index_update()
    cs, ci = math.cos(math.radians(SHARP)), math.cos(math.radians(INNER_SHARP))

    def smooth(e):
        if len(e.link_faces) != 2:
            return False
        a, b = e.link_faces
        if (a[inner] == 0) != (b[inner] == 0):
            return False
        return a.normal.dot(b.normal) > (cs if a[inner] == 0 else ci)
    out = {}
    for v in bm.verts:
        faces = list(v.link_faces)
        group = {f: f for f in faces}

        def root(f):
            while group[f] is not f:
                f = group[f]
            return f
        for e in v.link_edges:
            if smooth(e):
                a, b = e.link_faces
                group[root(a)] = root(b)
        total = {}
        for f in faces:
            r = root(f)
            total[r] = total.get(r, Vector()) + f.normal * f.calc_area()
        for l in v.link_loops:
            n = total[root(l.face)]
            out[l.face.index, v.index] = n.normalized() if n.length > 1e-12 else l.face.normal.copy()
    return out


def finish(me, piece, ratio=1.0):
    """Thin the chunk by collapse to `ratio`, simplify the seam, split the cut faces into a thin glowing lip and a
    dark rough core (each step kept only if it leaves the chunk as closed as it was and throws no point off it);
    back-to-back twin triangles are dropped first. Returns per-corner arrays."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    if drop_twins(bm):               # the cut left a fin: thin the chunk without it (a collapse across it opens the stone)
        me = bpy.data.meshes.new(me.name)
        bm.to_mesh(me)
    bm.free()
    thin = decimate(me, ratio)
    bm = bmesh.new()
    bm.from_mesh(thin)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    drop_twins(bm)
    inner = bm.faces.layers.int.get('inner')
    base = bm_bad(bm)
    reach = bm_reach(bm)
    trial = bm.copy()
    simplify_seam(trial, trial.faces.layers.int.get('inner'))
    if bm_bad(trial) <= base and tame(trial, reach):
        bm.free()
        bm = trial
    else:
        trial.free()
    inner = bm.faces.layers.int.get('inner')
    ring = False
    trial = bm.copy()
    ti = trial.faces.layers.int.get('inner')
    cut = [f for f in trial.faces if f[ti] == 1]
    if cut:
        res = bmesh.ops.inset_region(trial, faces=cut, thickness=LIP, depth=-.01, use_even_offset=True,
                                     use_boundary=True)
        for f in res['faces']:
            f[ti] = 2
        if bm_bad(trial) <= base and tame(trial, reach):
            bm.free()
            bm, ring = trial, True
        else:
            trial.free()
    inner = bm.faces.layers.int.get('inner')
    colour = bm.loops.layers.float_color.get('Color')
    onorm = bm.loops.layers.float_vector.get('onorm')
    uvl = bm.loops.layers.uv.get('UVMap')
    bmesh.ops.triangulate(bm, faces=bm.faces)
    drop_twins(bm)
    bm.normal_update()
    seam = set()
    if not ring:                        # no lip ring: the cut's corners on the seam glow instead
        for e in bm.edges:
            if len({f[inner] for f in e.link_faces}) == 2:
                seam.update(e.verts)
    P, N, U, C = [], [], [], []
    alpha = piece / 32
    normals = corner_normals(bm, inner)
    for f in bm.faces:
        kind = f[inner]
        for l in f.loops:
            P.append(l.vert.co[:])
            U.append(l[uvl].uv[:])
            N.append(normals[f.index, l.vert.index][:])
            if kind == 0:
                c = l[colour]
                C.append((c[0], c[1], c[2], alpha))
            else:
                glow = 1.0 if kind == 2 or l.vert in seam else 0.0
                C.append((DARK, TINT, glow, alpha))
    ntri = len(bm.faces)
    kinds = Counter(f[inner] for f in bm.faces)
    bad = bm_bad(bm)
    if bad:
        say(f'      {me.name}: {bad} edges not manifold (from the cut: {base})')
    bm.free()
    return dict(pos=np.array(P), nor=np.array(N), uv=np.array(U), col=np.array(C), ntri=ntri, open=bad,
                kinds=kinds, ring=ring)


# ---------------------------------------------------------------- glb out

def corner_key(g):
    """Corners that agree within a quarter texel, a degree and a colour step share one point."""
    return np.c_[np.round(g['pos'], 5), np.round(g['nor'] * 60), np.round(g['uv'] * 4096), np.round(g['col'] * 255)]


def corner_points(g):
    return len(np.unique(corner_key(g), axis=0))


def write_glb(path, chunks):
    bin_parts, views, accs, meshes, nodes = [], [], [], [], []
    size = 0

    def add(arr, comp, kind, target, minmax=False):
        nonlocal size
        b = arr.tobytes()
        pad = (-len(b)) % 4
        views.append({'buffer': 0, 'byteOffset': size, 'byteLength': len(b), 'target': target})
        bin_parts.append(b + b'\0' * pad)
        size += len(b) + pad
        a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(arr), 'type': kind}
        if minmax:
            a['min'] = arr.min(axis=0).tolist()
            a['max'] = arr.max(axis=0).tolist()
        accs.append(a)
        return len(accs) - 1

    for ch in chunks:
        g = ch['geo']
        key = corner_key(g)
        uniq, inv = np.unique(key, axis=0, return_inverse=True)
        first = np.zeros(len(uniq), dtype=np.int64)
        first[inv[::-1]] = np.arange(len(inv))[::-1]
        pos = g['pos'][first].astype(np.float32)
        nor = g['nor'][first].astype(np.float32)
        nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-12
        uv = g['uv'][first].astype(np.float32)
        col = g['col'][first].astype(np.float32)
        idx = inv.astype(np.uint16 if len(uniq) < 65536 else np.uint32)
        attrs = {'POSITION': add(pos, 5126, 'VEC3', 34962, True), 'NORMAL': add(nor, 5126, 'VEC3', 34962),
                 'TEXCOORD_0': add(uv, 5126, 'VEC2', 34962), 'COLOR_0': add(col, 5126, 'VEC4', 34962)}
        ia = add(idx, 5123 if idx.dtype == np.uint16 else 5125, 'SCALAR', 34963)
        meshes.append({'name': ch['name'], 'primitives': [{'attributes': attrs, 'indices': ia, 'material': 0}]})
        m = ch['rest']
        # the chunk node holds the bone's rest matrix and the extras; its one child holds the mesh, so Meshopt's
        # quantization may put its own scale and offset on the child without touching the chunk's matrix
        k = 1 + len(nodes)
        nodes.append({'name': ch['name'], 'matrix': [float(x) for x in m.T.ravel()], 'extras': ch['extras'],
                      'children': [k + 1]})
        nodes.append({'name': ch['name'] + '_mesh', 'mesh': len(meshes) - 1})
    root = {'name': 'guardian_chunks', 'children': list(range(1, len(nodes) + 1, 2))}
    gltf = {'asset': {'version': '2.0', 'generator': 'tools/guardian_chunks.py'},
            'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [root] + nodes, 'meshes': meshes,
            'materials': [{'name': 'guardian_stone', 'doubleSided': False,
                           'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .9}}],
            'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': size}]}
    js = json.dumps(gltf, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    binary = b''.join(bin_parts)
    total = 12 + 8 + len(js) + 8 + len(binary)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(binary), 0x004E4942) + binary)


# ---------------------------------------------------------------- build

REACH = .15           # a chunk's point may lie this far outside its piece's box (bone rest), no further


def check_reach(chunks):
    """Every chunk stays on its stone: no point outside its source piece's box (in the bone rest of extras.bone) by more
    than REACH, no edge longer than that box's diagonal. Returns one line per faulty chunk."""
    faults = []
    for c in chunks:
        lo, hi = c['box']
        pos = c['geo']['pos']
        out = np.maximum(lo - REACH - pos, pos - hi - REACH).max(axis=1)
        tri = pos.reshape(-1, 3, 3)
        edges = np.linalg.norm(tri - np.roll(tri, 1, axis=1), axis=2)
        diag = float(np.linalg.norm(hi - lo))
        far, longest = int((out > 0).sum()), float(edges.max())
        if far or longest > diag:
            faults.append(f"{c['name']}: {far} corners outside {c['extras']['piece']}'s box (+{REACH} m, worst "
                          f"{max(0.0, float(out.max())) + REACH:.2f} m out), longest edge {longest:.2f} m "
                          f"(box diagonal {diag:.2f} m), {c['geo']['ntri']} triangles")
    return faults


def count_for(name, span):
    """2-4 chunks: the breakable plates 3 (the wide back slabs 4, the head a face and two crown pieces), the rest 2."""
    if name == 'head':
        return 3
    if name in TWO:
        return 2
    if name in BREAK:
        return 4 if float(span.max()) > 4.5 else 3
    return 2


def head_plane(d):
    """Brow plane of the head in bone space: across the bone, a little above the eyes, tipped back."""
    pts = d['pos']
    rest = d['rest'][:3, :3]
    up_local = np.linalg.solve(rest, np.array([0, 1.0, 0]))
    up_local /= np.linalg.norm(up_local)
    fwd_local = np.linalg.solve(rest, np.array([0, 0, 1.0]))
    fwd_local /= np.linalg.norm(fwd_local)
    h = pts @ up_local
    lo, hi = h.min(), h.max()
    at = lo + (hi - lo) * float(RULES_HEAD)
    centre = pts.mean(axis=0)
    origin = centre + up_local * (at - centre @ up_local)
    normal = up_local * 1.0 - fwd_local * .25     # crown cut tips down toward the back
    return Vector(origin), Vector(normal / np.linalg.norm(normal))


RULES_HEAD = .62
FLAT_UV = (0.0, 0.0)


PRE = float(__import__("os").environ.get("PRE", .75))             # the piece is first thinned to this share of its triangles (fewer splits along each cut)
RATIOS = (1.0, .9, .8, .72, .66, .6, .55, .5, .44, .38, .34, .3, .27, .24, .21, .18)    # then every chunk, the first that meets SIZE_GOAL


def build(src, out, only=None):
    global FLAT_UV
    pieces, flat_uv, _, _ = load_body(src)
    FLAT_UV = flat_uv
    say('flat cap texel', flat_uv)
    rng = random.Random(1717)
    cut = []
    for name in PIECES:
        if name not in pieces or (only and name not in only):
            continue
        d = pieces[name]
        me = piece_mesh(name, d)
        bad = open_edges(me)
        vol, cen = volume_centre(me)
        _, _, span = extent(me)
        count = count_for(name, span)
        head = head_plane(d) if name == 'head' else None
        parts = fracture(name, me, count, rng, flat_uv, head, scale=CUT_SCALE, share=PRE)
        cut.append((name, d, parts, vol, cen))
        say(f'{name:13s} source {d["ntri"]:5d} tris, open edges {bad}, span {span.max():.2f} -> {len(parts)} chunks',
            [round(abs(volume_centre(m)[0]) / abs(vol), 2) for m in parts])
    for ratio in RATIOS:
        chunks = []
        for name, d, parts, vol, cen in cut:
            pc = Vector(cen)
            for n, m in enumerate(parts):
                g = finish(m, d['index'], ratio)
                if g['open']:
                    g = finish(m, d['index'], 1.0)
                v, c = volume_centre(m)
                # outward: from the piece's centre to the chunk's, pushed away from the bone line (bones run along +Y)
                o = c - pc
                o = o.normalized() if o.length > 1e-6 else Vector()
                radial = Vector((c.x, 0, c.z))
                if radial.length > 1e-6:
                    o = o + radial.normalized() * .6
                o = o.normalized() if o.length > 1e-6 else Vector((0, 0, 1))
                group = 'break' if name in BREAK else 'end'
                if name == 'head':
                    group = 'end' if n == 0 else 'break'
                chunks.append(dict(name=f'chunk_{name}_{n}', rest=d['rest'], geo=g,
                                   box=(d['pos'].min(axis=0), d['pos'].max(axis=0)), extras=dict(
                    piece=name, piece_index=d['index'], bone=d['bone'], chunk=n, chunks=len(parts), group=group,
                    centre=[round(x, 4) for x in c], outward=[round(x, 4) for x in o], volume=round(abs(v), 5),
                    triangles=g['ntri'])))
        total = sum(c['geo']['ntri'] for c in chunks)
        points = sum(corner_points(c['geo']) for c in chunks)
        size = 10.6 * points + 14 * total             # packed bytes, measured on this file's Meshopt output
        kinds = Counter()
        for c in chunks:
            kinds.update(c['geo']['kinds'])
        say('  by kind (0 outer, 1 inner, 2 lip):', dict(kinds))
        say(f'chunk ratio {ratio}: {len(chunks)} chunks {total} triangles (limit {TRI_LIMIT}), {points} points, '
            f'about {size / 1000:.0f} KB packed')
        if size <= SIZE_GOAL and total <= TRI_LIMIT:
            break
    for c in chunks:
        e = c['extras']
        say(f"  {c['name']:20s} {e['group']:5s} {e['triangles']:5d} tris open {c['geo']['open']} vol {e['volume']}")
    faults = check_reach(chunks)
    if faults:
        for f in faults:
            say('  OFF THE STONE', f)
        raise SystemExit(f'{len(faults)} chunks reach off their piece (a spike from the cut); nothing written:\n  '
                         + '\n  '.join(faults))
    write_glb(out, chunks)
    say('wrote', out)
    report = {c['name']: dict(c['extras'], open=c['geo']['open']) for c in chunks}
    json.dump(report, open(out.replace('.glb', '.json'), 'w'), indent=1)
    if total > TRI_LIMIT:
        raise SystemExit(f'over budget: {total} triangles')


# ---------------------------------------------------------------- check sheet

def sheet_material(maps):
    mat = bpy.data.materials.new('chunk_stone')
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Color'
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(attr.outputs['Color'], sep.inputs['Color'])
    occ = nt.nodes.new('ShaderNodeTexImage')
    occ.image = maps['colossus_occlusion']
    occ.image.colorspace_settings.name = 'Non-Color'
    ramp = nt.nodes.new('ShaderNodeMix')
    ramp.data_type = 'RGBA'
    ramp.inputs['A'].default_value = (.16, .17, .19, 1)
    ramp.inputs['B'].default_value = (.70, .68, .63, 1)
    nt.links.new(occ.outputs['Color'], ramp.inputs['Factor'])
    dark = nt.nodes.new('ShaderNodeMath')           # R: 1 stone, .35 dark stone (squared: .12 of the light)
    dark.operation = 'POWER'
    dark.inputs[1].default_value = 2.0
    nt.links.new(sep.outputs['Red'], dark.inputs[0])
    mul = nt.nodes.new('ShaderNodeMix')
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs['Factor'].default_value = 1
    nt.links.new(ramp.outputs['Result'], mul.inputs['A'])
    nt.links.new(dark.outputs[0], mul.inputs['B'])
    nt.links.new(mul.outputs['Result'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .9
    ntex = nt.nodes.new('ShaderNodeTexImage')
    ntex.image = maps['colossus_normal']
    ntex.image.colorspace_settings.name = 'Non-Color'
    nmap = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(ntex.outputs['Color'], nmap.inputs['Color'])
    nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Emission Color'].default_value = (.55, .15, 1.0, 1)
    glow = nt.nodes.new('ShaderNodeMath')
    glow.operation = 'MULTIPLY'
    glow.inputs[1].default_value = 5.0
    nt.links.new(sep.outputs['Blue'], glow.inputs[0])
    nt.links.new(glow.outputs[0], bsdf.inputs['Emission Strength'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def sheet(chunks_glb, body_glb, folder, maps_glb=None):
    """Four panels: the body itself (its glb imported, rest pose), the chunks whole in the same shot, exploded front
    three-quarter, exploded back three-quarter. maps_glb: where the colossus maps are when the body has none."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gltf, binary = read_glb(maps_glb or body_glb)
    maps = {}
    for im in gltf['images']:
        bv = gltf['bufferViews'][im['bufferView']]
        path = f"{folder}/{im['name']}.jpg"
        open(path, 'wb').write(binary[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
        maps[im['name']] = bpy.data.images.load(path)
    bpy.ops.import_scene.gltf(filepath=body_glb)
    scene = bpy.context.scene
    mat = sheet_material(maps)
    body_obs = list(scene.objects)
    for o in body_obs:
        if o.type == 'ARMATURE' and o.animation_data:
            o.animation_data.action = None
            for pb in o.pose.bones:
                pb.matrix_basis = Matrix()
        if o.type == 'MESH':
            if o.name.startswith('guardian_body') or (o.data and o.data.name.startswith('guardian_body')):
                o.data.materials.clear()
                o.data.materials.append(mat)
            else:
                o.hide_render = True
    bpy.ops.import_scene.gltf(filepath=chunks_glb)
    for o in scene.objects:
        if o not in body_obs:
            o.select_set(False)
    obs = [o for o in scene.objects if 'piece' in o.keys()]
    say(len(obs), 'chunk nodes')
    for o in obs:
        for c in o.children:
            c.data.materials.clear()
            c.data.materials.append(mat)
    bpy.context.view_layer.update()
    rest = {o.name: o.matrix_world.copy() for o in obs}
    centre = {}
    for o in obs:
        c = o.matrix_world @ Vector(o['centre'])
        centre.setdefault(o['piece'], []).append(c)
    pc = {k: sum(v, Vector()) / len(v) for k, v in centre.items()}
    body_c = Vector((0, 0, 4.6))

    def explode(amount):
        for o in obs:
            m = rest[o.name]
            d = (m.to_3x3() @ Vector(o['outward'])).normalized()
            spread = (pc[o['piece']] - body_c) * .18
            o.matrix_world = Matrix.Translation(d * amount + spread * (amount > 0)) @ m
        bpy.context.view_layer.update()

    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y = 320, 720
    scene.eevee.taa_render_samples = 48
    for key in ('use_shadows', 'use_raytracing'):
        if hasattr(scene.eevee, key):
            setattr(scene.eevee, key, True)
    scene.view_settings.view_transform = 'AgX'
    world = bpy.data.worlds.new('night')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (.012, .016, .03, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    scene.world = world

    def light(kind, name, location, energy, colour, size=1.0, aim=(0, 0, 4.5)):
        data = bpy.data.lights.new(name, kind)
        data.energy = energy
        data.color = colour
        if kind == 'AREA':
            data.size = size
        obj = bpy.data.objects.new(name, data)
        obj.location = location
        obj.rotation_euler = (Vector(aim) - Vector(location)).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(obj)
        return obj

    light('SUN', 'key', (6, -8, 12), 4.0, (1.0, .93, .82))
    light('AREA', 'fill', (-16, -10, 6), 3500, (.35, .45, .8), 14)
    light('AREA', 'rim', (10, 16, 8), 6000, (1.0, .7, .45), 10)
    light('AREA', 'back', (-8, 14, 4), 3000, (.5, .6, 1.0), 10)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.lens = 36
    shots = [('body', 0.0, (0, -27, 5.0)), ('whole', 0.0, (0, -27, 5.0)), ('front', 1.1, (15, -24, 7.5)),
             ('back', 1.1, (-15, 24, 7.5))]
    paths = []
    for name, amount, frm in shots:
        for o in body_obs:
            if o.type == 'MESH' and o.name.startswith('guardian_body'):
                o.hide_render = name != 'body'
        for o in obs:
            for c in o.children:
                c.hide_render = name == 'body'
        explode(amount)
        cam.location = frm
        cam.rotation_euler = (Vector((0, 0, 4.7)) - Vector(frm)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = f'{folder}/chunks-{name}.png'
        bpy.ops.render.render(write_still=True)
        paths.append(scene.render.filepath)
    tiles = []
    for p in paths:
        im = bpy.data.images.load(p)
        a = np.array(im.pixels[:], dtype=np.float32).reshape(im.size[1], im.size[0], 4)
        tiles.append(a)
    w = sum(t.shape[1] for t in tiles)
    out = np.concatenate(tiles, axis=1)[:, :1280] if w >= 1280 else np.pad(
        np.concatenate(tiles, axis=1), ((0, 0), (0, 1280 - w), (0, 0)))
    img = bpy.data.images.new('sheet', 1280, 720, alpha=True)
    img.pixels = out.ravel()
    img.filepath_raw = f'{folder}/chunks-sheet.png'
    img.file_format = 'PNG'
    img.save()
    say('wrote', img.filepath_raw)


def default_source():
    """public/guardian-body.glb (rig and body) when it exists, else public/guardian.glb."""
    import os
    pub = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')
    body = os.path.join(pub, 'guardian-body.glb')
    return body if os.path.exists(body) else os.path.join(pub, 'guardian.glb')


def readable(src, out):
    """A Meshopt-packed source is decoded first (gltf-transform copy) to a file beside the output."""
    import subprocess
    gltf, _ = read_glb(src)
    if 'EXT_meshopt_compression' not in gltf.get('extensionsUsed', []):
        return src
    plain = out.replace('.glb', '-source.glb')
    say('decoding Meshopt source to', plain)
    subprocess.run(f'npx -y @gltf-transform/cli@4.5.1 copy "{src}" "{plain}"', shell=True, check=True)
    return plain


if __name__ == '__main__':
    import argparse
    mode = ARGS[0]
    if mode == 'build':
        ap = argparse.ArgumentParser(prog='guardian_chunks.py -- build')
        ap.add_argument('out')
        ap.add_argument('--source', default=default_source())
        ap.add_argument('--only', default=None, help='comma-separated pieces (a test build)')
        a = ap.parse_args(ARGS[1:])
        build(readable(a.source, a.out), a.out, a.only.split(',') if a.only else None)
    elif mode == 'sheet':
        sheet(ARGS[1], ARGS[2], ARGS[3], ARGS[4] if len(ARGS) > 4 else None)
