"""Thins the clips of a rigged GLB without a decoder: what three.js reads as it is.

uv run --no-project --with numpy==2.2.6 python -I tools/slim.py <in.glb> <out.glb>

- One time accessor per clip, shared by its tracks, when their key times agree.
- A track that never changes keeps one key (its value), so a bone still holds its pose in that clip.
- Turns as 16-bit normalised numbers (glTF allows them for rotation outputs). Moves and scales stay floats.
The mesh, skin, images and every other part are copied byte for byte. Key times do not change: a blow still lands on
the same tick. Used by tools/shadow.py's output: public/shadow.glb.
"""
import json
import pathlib
import struct
import sys

import numpy as np

WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
KIND = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}

data = pathlib.Path(sys.argv[1]).read_bytes()
size = struct.unpack('<I', data[12:16])[0]
gltf = json.loads(data[20:20 + size])
binary = data[28 + size:]
accessors, views = gltf['accessors'], gltf['bufferViews']
if any('sparse' in a for a in accessors):
    raise SystemExit('slim.py: sparse accessors are unsupported')
if any(s.get('interpolation') == 'CUBICSPLINE' for clip in gltf.get('animations', []) for s in clip['samplers']):
    raise SystemExit('slim.py: CUBICSPLINE samplers are unsupported')


def read(index):
    a = accessors[index]
    view = views[a['bufferView']]
    width, kind = WIDE[a['type']], np.dtype(KIND[a['componentType']])
    stride = view.get('byteStride', width * kind.itemsize)
    start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
    raw = np.lib.stride_tricks.as_strided(np.frombuffer(binary, np.uint8, offset=start),
                                          (a['count'], width * kind.itemsize), (stride, 1))
    values = np.ascontiguousarray(raw).view(kind).reshape(a['count'], width).astype(np.float64)
    if a.get('normalized'):
        values = np.maximum(values / np.iinfo(kind).max, -1) if kind.kind == 'i' else values / np.iinfo(kind).max
    return values


animated = {i for clip in gltf.get('animations', []) for s in clip['samplers'] for i in (s['input'], s['output'])}
kept = [i for i in range(len(accessors)) if i not in animated]
old_views = {accessors[i]['bufferView'] for i in kept if 'bufferView' in accessors[i]}
old_views |= {image['bufferView'] for image in gltf.get('images', []) if 'bufferView' in image}

out, new_views, view_map = bytearray(), [], {}


def put(chunk, **more):
    while len(out) % 4:
        out.append(0)
    new_views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(chunk), **more})
    out.extend(chunk)
    return len(new_views) - 1


for index in sorted(old_views):
    view = views[index]
    start = view.get('byteOffset', 0)
    more = {k: v for k, v in view.items() if k in ('byteStride', 'target')}
    view_map[index] = put(binary[start:start + view['byteLength']], **more)

new_accessors, accessor_map = [], {}
for i in kept:
    a = dict(accessors[i])
    if 'bufferView' in a:
        a['bufferView'] = view_map[a['bufferView']]
    accessor_map[i] = len(new_accessors)
    new_accessors.append(a)


def add(values, component, kind, normalized=False, bounds=False):
    a = {'bufferView': put(values.tobytes()), 'componentType': component, 'count': len(values), 'type': kind}
    if normalized:
        a['normalized'] = True
    if bounds:
        a['min'], a['max'] = [float(v) for v in values.min(0)], [float(v) for v in values.max(0)]
    new_accessors.append(a)
    return len(new_accessors) - 1


for clip in gltf.get('animations', []):
    times = {}
    def time_accessor(values):
        key = values.astype(np.float32).tobytes()
        if key not in times:
            times[key] = add(values.astype(np.float32).reshape(-1, 1), 5126, 'SCALAR', bounds=True)
        return times[key]
    samplers = []
    for channel in clip['channels']:
        sampler = clip['samplers'][channel['sampler']]
        t, v = read(sampler['input']), read(sampler['output'])
        rotation = channel['target']['path'] == 'rotation'
        if rotation:
            # q and -q are one turn: keep each key on the side of the one before, then 16 bits.
            for k in range(1, len(v)):
                if np.dot(v[k], v[k - 1]) < 0:
                    v[k] = -v[k]
        if sampler.get('interpolation', 'LINEAR') != 'CUBICSPLINE' and np.allclose(v, v[0], atol=1e-6):
            t, v = t[:1], v[:1]
        output = (add(np.round(np.clip(v, -1, 1) * 32767).astype('<i2'), 5122, 'VEC4', normalized=True) if rotation
                  else add(v.astype('<f4'), 5126, accessors[sampler['output']]['type']))
        samplers.append({'input': time_accessor(t), 'output': output, 'interpolation': sampler.get('interpolation', 'LINEAR')})
        channel['sampler'] = len(samplers) - 1
    clip['samplers'] = samplers


for mesh in gltf.get('meshes', []):
    for primitive in mesh['primitives']:
        primitive['attributes'] = {k: accessor_map[v] for k, v in primitive['attributes'].items()}
        if 'indices' in primitive:
            primitive['indices'] = accessor_map[primitive['indices']]
        if 'targets' in primitive:
            primitive['targets'] = [{k: accessor_map[v] for k, v in target.items()} for target in primitive['targets']]
for skin in gltf.get('skins', []):
    if 'inverseBindMatrices' in skin:
        skin['inverseBindMatrices'] = accessor_map[skin['inverseBindMatrices']]
for image in gltf.get('images', []):
    if 'bufferView' in image:
        image['bufferView'] = view_map[image['bufferView']]

gltf['accessors'], gltf['bufferViews'] = new_accessors, new_views
while len(out) % 4:
    out.append(0)
gltf['buffers'] = [{'byteLength': len(out)}]
text = json.dumps(gltf, separators=(',', ':')).encode()
text += b' ' * (-len(text) % 4)
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(text) + 8 + len(out))
glb += struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(out), 0x004E4942) + bytes(out)
pathlib.Path(sys.argv[2]).write_bytes(glb)
print(f'{len(data)} -> {len(glb)} bytes')
