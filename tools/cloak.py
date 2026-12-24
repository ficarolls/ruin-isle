"""Builds public/cloak.glb: the Keeper's own great cloak, alone, for Tavi to wear on the shore.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/cloak.py -- public/keeper.glb public/cloak.glb
  The source is decoded if Meshopt-packed; the static export runs
  npx -y @gltf-transform/cli@4.5.1 meshopt --level high (except CLOAK_RAW=1).

It takes from keeper.glb (built by tools/keeper.py) in its bind pose, where the cloak hangs straight down:
- the cloak `Cape` whole (its front, back and rim, the gold zigzag near the hem, its `_fold` shading attribute),
- from the body `KeeperBody` only the red mantle over the shoulders with its ragged dark rim and the hood roll behind
  the neck, and the round gold clasp that holds the mantle shut on the chest (told apart by the texture's colour at each
  face and by where the face lies, as tools/keeper.py does),
and joins them into one static mesh `cloak` with one material on the Keeper's own texture (cropped to what the cloak
uses). No skin, no bones, no clips, no weapons.

The cloak's frame, in glTF terms, metres at the Keeper's true size (keeper.glb is 1 tall, the Keeper 2.2 m):
- the origin is the collar point: between the shoulders, at the top of the mantle by the neck, halfway between the
  front and the back of the neck;
- +Y up, the cloak hanging down -Y; X across the shoulders (the wearer's left at -X); the cloak's back, the outside
  away from the wearer, toward +Z (the wearer looks toward -Z).
The node `cloak` carries extras `collar` (the mantle's width from shoulder to shoulder), `length` (collar point to the
lowest point of the hem) and `hem` (the width across the hem), all in metres; the scene's extras `cloak` repeat them.
`_fold` (three.js `_fold`) is the Keeper's cape attribute, -1 deep in a fold to 1 on a ridge, 0 on the mantle and clasp.
"""
import json
import os
import pathlib
import struct
import subprocess
import sys
import tempfile

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from finish_glb import CLI, finish_glb, read_glb

SRC, OUT = sys.argv[sys.argv.index("--") + 1:][:2]
# Blender and cape_fold() need uncompressed accessors from the Keeper's file.
if 'EXT_meshopt_compression' in read_glb(SRC)[0].get('extensionsUsed', []):
    decoded = tempfile.TemporaryDirectory()
    source = str(pathlib.Path(decoded.name) / 'keeper.glb')
    subprocess.run(f'{CLI} copy "{SRC}" "{source}"', shell=True, check=True)
    SRC = source
HEIGHT = 2.2              # the Keeper's height; keeper.glb is 1 tall (see its scene extras `keeper.height`)
ZCUT = .745               # as in tools/keeper.py: the body's red above this is the mantle (and hood roll, clasp)
TEXTURE = 1024            # the cropped texture's longer side, at most: the mantle's fine folds want the full texels
M = 'mixamorig:'

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
keeper = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
keeper.data.pose_position = 'REST'         # the bind pose: arms hang down, the cloak as tools/keeper.py made it
keeper.animation_data_clear()
body, cape = bpy.data.objects['KeeperBody'], bpy.data.objects['Cape']
to_arm = keeper.matrix_world.inverted()   # world -> armature space: front +X, the Keeper's left +Y, up +Z, 1 tall
bone_at = lambda name: keeper.data.bones[M + name].head_local

material = body.data.materials[0]
image = next(n for n in material.node_tree.nodes if n.type == 'TEX_IMAGE').image
w, h = image.size
pixels = np.empty(w * h * 4, np.float32)
image.pixels.foreach_get(pixels)
tex = pixels.reshape(h, w, 4)[:, :, :3]

red = lambda c: c[0] > .25 and c[0] > c[1] * 2.6 and c[0] > c[2] * 2.4          # the cloak's red, as in keeper.py
reddish = lambda c: c[0] > .12 and c[0] > c[1] * 1.8 and c[0] > c[2] * 1.6      # its shaded tones
dark = lambda c: max(c) < .16                                                     # the ragged rim, the inside
teal = lambda c: c[1] > c[0] * 1.2 and c[2] > c[0] * 1.2                          # the scarf
gold = lambda c: c[0] > .45 and c[1] > c[0] * .4 and c[2] < c[1] * .7             # the clasp, the chest


def evaluated(obj):
    """The object's mesh as the bind pose deforms it, in armature space, as a bmesh."""
    dg = bpy.context.evaluated_depsgraph_get()
    e = obj.evaluated_get(dg)
    bm = bmesh.new()
    bm.from_mesh(e.to_mesh())
    bm.transform(to_arm @ obj.matrix_world)
    bm.normal_update()
    e.to_mesh_clear()
    return bm


def face_color(f, uv):
    found = [tex[min(h - 1, int(l[uv].uv[1] % 1 * h)), min(w - 1, int(l[uv].uv[0] % 1 * w))] for l in f.loops]
    return np.mean(found, axis=0)


# ---------------------------------------------------------------- the mantle and the clasp from the body
bm = evaluated(body)
uv = bm.loops.layers.uv.active
colors = {f: face_color(f, uv) for f in bm.faces}
neck = bone_at('Neck').copy()
across0 = (bone_at('LeftShoulder').y + bone_at('RightShoulder').y) / 2
head_z = bone_at('Head').z

# The clasp: the round gold boss on the chest where the mantle's two ends meet, the foremost gold at the collar.
near = [f for f in bm.faces if gold(colors[f]) and .76 < f.calc_center_median().z < .81
        and abs(f.calc_center_median().y - neck.y) < .03]
seed = max(near, key=lambda f: f.calc_center_median().x)
boss = seed.calc_center_median() - Vector((.016, 0, 0))
# Only the boss's own skin: faces round its middle that face out of it; the breastplate behind faces forward.
clasp = {f for f in bm.faces if (f.calc_center_median() - boss).length < .024 and not red(colors[f])
         and not teal(colors[f]) and (f.calc_center_median() - boss).normalized().dot(f.normal) > .55}
print('CLASP at', tuple(round(c, 3) for c in boss), 'faces', len(clasp))

# The mantle: red above the cut, then the ragged dark rim and shaded folds that touch it, never the scarf or the head.
mantle = {f for f in bm.faces if red(colors[f]) and ZCUT - .03 <= f.calc_center_median().z < head_z}
for _ in range(4):
    grow = {o for f in mantle for e in f.edges for o in e.link_faces if o not in mantle and o not in clasp
            and (reddish(colors[o]) or dark(colors[o])) and not teal(colors[o]) and not gold(colors[o]) and o.calc_center_median().z > ZCUT - .05}
    if not grow:
        break
    mantle |= grow
# Islands: one mantle; specks of red elsewhere on the body (a fleck on the tunic, a lip) go.
left, islands = set(mantle), []
while left:
    stack, part = [left.pop()], set()
    while stack:
        f = stack.pop()
        part.add(f)
        for e in f.edges:
            for o in e.link_faces:
                if o in left:
                    left.discard(o)
                    stack.append(o)
    islands.append(part)
islands.sort(key=len, reverse=True)
print('MANTLE islands', [len(p) for p in islands[:8]])
mantle = set().union(*[p for p in islands if len(p) >= 40])
# Small holes inside the mantle (a face of another shade among red ones) close: a face whose edges are mostly mantle's.
for _ in range(2):
    mantle |= {o for f in mantle for e in f.edges for o in e.link_faces if o not in mantle and o not in clasp
               and not teal(colors[o]) and not gold(colors[o]) and sum(any(x in mantle for x in e2.link_faces if x is not o) for e2 in o.edges) >= len(o.edges) - 1}
keep = mantle | clasp
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context='FACES')
# Pinholes left where a face of the breastplate or scarf showed through close; the neck and the open rim stay open.
filled = bmesh.ops.holes_fill(bm, edges=bm.edges[:], sides=12)['faces']
print('BODY pinholes closed', len(filled))
print('BODY kept', len(mantle), 'mantle +', len(clasp), 'clasp faces')
body_part = bpy.data.meshes.new('mantle')
bm.to_mesh(body_part)
bm.free()


# ---------------------------------------------------------------- the cloak, its _fold from the file itself
def cape_fold():
    """keeper.glb's _FOLD of the Cape (normalized shorts), in the file's vertex order."""
    data = open(SRC, 'rb').read()
    size = struct.unpack('<I', data[12:16])[0]
    gltf = json.loads(data[20:20 + size])
    binary = data[20 + size + 8:]
    prim = next(m for m in gltf['meshes'] if m['name'] == 'Cape')['primitives'][0]
    acc = gltf['accessors'][prim['attributes']['_FOLD']]
    view = gltf['bufferViews'][acc['bufferView']]
    kind, scale = {5122: (np.int16, 32767.0), 5120: (np.int8, 127.0), 5126: (np.float32, 1.0)}[acc['componentType']]
    stride = view.get('byteStride', np.dtype(kind).itemsize)
    start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    raw = np.ndarray((acc['count'],), dtype=kind, buffer=binary, offset=start, strides=(stride,))
    return np.maximum(raw / scale, -1.0)


fold = cape_fold()
bm = evaluated(cape)
print('CAPE verts', len(bm.verts), 'file _FOLD', len(fold))
layer = bm.verts.layers.float.new('_fold')
if len(fold) == len(bm.verts):
    for v in bm.verts:
        v[layer] = float(fold[v.index])
else:
    print('WARNING: the cape\'s vertices do not match the file\'s, _fold left 0')
cape_part = bpy.data.meshes.new('cape')
bm.to_mesh(cape_part)
bm.free()

# ---------------------------------------------------------------- one mesh in the cloak's own frame
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
objs = []
for mesh in (cape_part, body_part):
    mesh.materials.clear()
    mesh.materials.append(material)
    o = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.scene.collection.objects.link(o)
    objs.append(o)
for o in objs:
    if '_fold' not in o.data.attributes:
        o.data.attributes.new('_fold', 'FLOAT', 'POINT')
    part = o.data.attributes.new('part', 'INT', 'POINT')
    part.data.foreach_set('value', [int(o.data is body_part)] * len(o.data.vertices))
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
cloak = bpy.context.view_layer.objects.active
cloak.name = cloak.data.name = 'cloak'
me = cloak.data

points = np.array([v.co[:] for v in me.vertices])
is_body = np.zeros(len(me.vertices), np.int32)
me.attributes['part'].data.foreach_get('value', is_body)
me.attributes.remove(me.attributes['part'])
mantle_ids = np.flatnonzero(is_body)
mp = points[mantle_ids]
# The collar point: across, between the shoulders; up, the mantle's top by the neck; deep, the neck's middle.
by_neck = mp[np.abs(mp[:, 1] - across0) < .07]
collar = Vector((neck.x, across0, by_neck[:, 2].max()))
# Armature space (front +X, left +Y, up +Z) -> Blender export space (front +Y, left -X, up +Z), which the glTF
# exporter writes as front -Z, left -X, up +Y: the back toward +Z.
frame = Matrix.Diagonal((HEIGHT, HEIGHT, HEIGHT, 1)) @ Matrix.Rotation(np.pi / 2, 4, 'Z') @ Matrix.Translation(-collar)
me.transform(frame)
me.update()

points = np.array([v.co[:] for v in me.vertices])
mp = points[mantle_ids]
lowest = points[:, 2].min()
hem_band = points[points[:, 2] < lowest + .12 * -lowest]
extras = {'collar': round(float(mp[:, 0].max() - mp[:, 0].min()), 3), 'length': round(float(-lowest), 3),
          'hem': round(float(hem_band[:, 0].max() - hem_band[:, 0].min()), 3)}
print('EXTRAS', json.dumps(extras), 'triangles', sum(len(p.vertices) - 2 for p in me.polygons))

# ---------------------------------------------------------------- the texture: only the part the cloak uses
uvs = np.array([d.uv[:] for d in me.uv_layers.active.data]) % 1.0
lo, hi = uvs.min(axis=0), uvs.max(axis=0)
pad = 4 / w
lo, hi = np.maximum(lo - pad, 0), np.minimum(hi + pad, 1)
x0, x1 = int(lo[0] * w), int(np.ceil(hi[0] * w))
y0, y1 = int(lo[1] * h), int(np.ceil(hi[1] * h))
crop = pixels.reshape(h, w, 4)[y0:y1, x0:x1].copy()
print('TEXTURE crop', (x0, y0, x1, y1), 'of', (w, h))
cropped = bpy.data.images.new('cloak', x1 - x0, y1 - y0, alpha=False)
cropped.pixels.foreach_set(crop.ravel())
side = max(x1 - x0, y1 - y0)
if side > TEXTURE:
    k = TEXTURE / side
    cropped.scale(max(1, round((x1 - x0) * k)), max(1, round((y1 - y0) * k)))
for d in me.uv_layers.active.data:
    u, v = d.uv[0] % 1.0, d.uv[1] % 1.0
    d.uv = ((u * w - x0) / (x1 - x0), (v * h - y0) / (y1 - y0))
material.name = 'cloak'
tex_node = next(n for n in material.node_tree.nodes if n.type == 'TEX_IMAGE')
tex_node.image = cropped
material.use_backface_culling = False
cloak['collar'], cloak['length'], cloak['hem'] = extras['collar'], extras['length'], extras['hem']

for i in list(bpy.data.images):
    if i is not cropped:
        bpy.data.images.remove(i)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=False, export_skins=False,
                          export_morph=False, export_image_format='JPEG', export_jpeg_quality=88, export_yup=True,
                          export_attributes=True, export_extras=True, export_materials='EXPORT')

data = open(OUT, 'rb').read()
size = struct.unpack('<I', data[12:16])[0]
gltf = json.loads(data[20:20 + size])
gltf['scenes'][0]['extras'] = {'cloak': extras}     # not the Keeper's blow table the import brought along
text = json.dumps(gltf, separators=(',', ':')).encode()
text += b' ' * (-len(text) % 4)
rest = data[20 + size:]
open(OUT, 'wb').write(struct.pack('<III', 0x46546C67, 2, 20 + len(text) + len(rest))
                      + struct.pack('<II', len(text), 0x4E4F534A) + text + rest)
for step in [] if os.environ.get('CLOAK_RAW') else (['quantize'], ['prune']):
    subprocess.run(f'npx --yes @gltf-transform/cli@4 {step[0]} "{OUT}" "{OUT}" ' + ' '.join(step[1:]), shell=True, check=True)
if not os.environ.get('CLOAK_RAW'):
    finish_glb(OUT, animated=False)
print('WROTE', OUT, os.path.getsize(OUT), 'bytes')
