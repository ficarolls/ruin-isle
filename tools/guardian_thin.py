"""Thin the guardian's new clips: drop the constant translation (all but the hips) and scale channels, which only
repeat the rest pose, and every channel of the bones no stone hangs on (fingers, toes, the head's end: the pieces are
bound only to the 25 piece bones and their parents). The emptied accessors stay; the next gltf-transform step
(quantize) prunes them.
  uv run --no-project python -I tools/guardian_thin.py IN.glb OUT.glb Clip,Clip,...
"""
import json
import struct
import sys

UNBOUND = ('HandThumb', 'HandIndex', 'HandMiddle', 'HandRing', 'HandPinky', 'ToeBase', 'Toe_End', 'HeadTop_End')
COMPONENTS = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}


def main(source, target, names):
    data = open(source, 'rb').read()
    size = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20 + size])
    binary = data[28 + size:]
    clips = set(names.split(','))

    def values(index):
        a = gltf['accessors'][index]
        assert a['componentType'] == 5126 and 'sparse' not in a, 'float accessors only'
        v = gltf['bufferViews'][a['bufferView']]
        n = COMPONENTS[a['type']]
        stride = v.get('byteStride', 4 * n)
        start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return [struct.unpack_from(f'<{n}f', binary, start + i * stride) for i in range(a['count'])]
    dropped = kept = 0
    for anim in gltf.get('animations', []):
        if anim['name'] not in clips:
            continue
        keep = []
        for ch in anim['channels']:
            path, node = ch['target']['path'], gltf['nodes'][ch['target']['node']]['name']
            if any(k in node for k in UNBOUND):
                dropped += 1
                continue
            if path == 'rotation' or (path == 'translation' and node.endswith('Hips')):
                keep.append(ch)
                continue
            out = values(anim['samplers'][ch['sampler']]['output'])
            if any(max(abs(x - y) for x, y in zip(o, out[0])) > 1e-5 for o in out):
                keep.append(ch)
            else:
                dropped += 1
        samplers = []
        for ch in keep:
            samplers.append(anim['samplers'][ch['sampler']])
            ch['sampler'] = len(samplers) - 1
        anim['channels'], anim['samplers'] = keep, samplers
        kept += len(keep)
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    blob = struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(binary)) + struct.pack('<II', len(text), 0x4E4F534A) + text
    blob += struct.pack('<II', len(binary), 0x004E4942) + binary
    open(target, 'wb').write(blob)
    print('thin: channels dropped', dropped, 'kept', kept)


if __name__ == '__main__':
    main(*sys.argv[1:4])
