"""Extract the two colossus phone maps and remove them from the shipped guardian GLB.

No mesh is decoded or compressed again. All other buffer bytes, including the stills'
Meshopt data, are copied unchanged. Run after guardian_pieces.py's ship step:
  uv run --no-project python -I tools/glb_unmap.py public/guardian.glb public/guardian.glb public
"""
import json
import struct
import sys
from pathlib import Path

MAPS = {'colossus_normal': 'colossus-normal-512.jpg', 'colossus_occlusion': 'colossus-occlusion-256.jpg'}
MESHOPT = 'EXT_meshopt_compression'


def unmap(source, target, maps_dir):
    data = source.read_bytes()
    assert struct.unpack_from('<III', data) == (0x46546C67, 2, len(data))
    size, kind = struct.unpack_from('<II', data, 12)
    assert kind == 0x4E4F534A
    gltf = json.loads(data[20:20 + size])
    bin_size, kind = struct.unpack_from('<II', data, 20 + size)
    assert kind == 0x004E4942 and 28 + size + bin_size == len(data)
    binary = data[28 + size:]

    # The ship step's still copies have no material or textures of their own. Refuse a different layout.
    images = gltf['images']
    assert {image['name'] for image in images} == MAPS.keys() and len(images) == 2
    material, = gltf['materials']
    assert material['name'] == 'guardian_stone'
    textures = gltf['textures']
    assert len(textures) == 2
    for slot, name in [(material.pop('normalTexture'), 'colossus_normal'),
                       (material['pbrMetallicRoughness'].pop('baseColorTexture'), 'colossus_occlusion')]:
        assert images[textures[slot['index']]['source']]['name'] == name
    for key in ('images', 'textures', 'samplers'):
        del gltf[key]

    views = gltf['bufferViews']
    removed = {image['bufferView'] for image in images}
    ranges, pictures = [], {}
    for image in images:
        view = views[image['bufferView']]
        at, length = view.get('byteOffset', 0), view['byteLength']
        assert view['buffer'] == 0 and at % 4 == 0 and image['mimeType'] == 'image/jpeg'
        pictures[MAPS[image['name']]] = binary[at:at + length]
        ranges.append((at, at + length + (-length % 4)))
    ranges.sort()
    assert ranges[0][1] <= ranges[1][0] <= ranges[1][1] <= len(binary)

    # Keep the fallback buffer's addresses and every remaining byte, shifting only main-buffer offsets.
    def shift(view):
        if view['buffer'] != 0:
            return
        at = view.get('byteOffset', 0)
        end = at + view['byteLength']
        assert all(end <= start or at >= stop for start, stop in ranges)
        view['byteOffset'] = at - sum(stop - start for start, stop in ranges if stop <= at)

    kept, view_map = [], {}
    for i, view in enumerate(views):
        if i in removed:
            continue
        shift(view)
        compressed = view.get('extensions', {}).get(MESHOPT)
        if compressed:
            shift(compressed)
        view_map[i] = len(kept)
        kept.append(view)
    for accessor in gltf['accessors']:
        if 'bufferView' in accessor:
            accessor['bufferView'] = view_map[accessor['bufferView']]
        if 'sparse' in accessor:
            for part in ('indices', 'values'):
                sparse = accessor['sparse'][part]
                sparse['bufferView'] = view_map[sparse['bufferView']]
    gltf['bufferViews'] = kept

    out = bytearray()
    at = 0
    for start, stop in ranges:
        out.extend(binary[at:start])
        at = stop
    out.extend(binary[at:])
    gltf['buffers'][0]['byteLength'] = len(out)
    header = json.dumps(gltf, separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    blob = (struct.pack('<III', 0x46546C67, 2, 28 + len(header) + len(out))
            + struct.pack('<II', len(header), 0x4E4F534A) + header
            + struct.pack('<II', len(out), 0x004E4942) + out)

    for name, picture in pictures.items():
        (maps_dir / name).write_bytes(picture)
    target.write_bytes(blob)
    print(f'{source.name}: {len(data)} -> {len(blob)} bytes')


if __name__ == '__main__':
    unmap(*map(Path, sys.argv[1:]))
