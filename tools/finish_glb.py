"""Final GLB packing shared by the vigil's model builders."""
import json
import pathlib
import struct
import subprocess
import tempfile

TOOLS = pathlib.Path(__file__).resolve().parent
CLI = 'npx -y @gltf-transform/cli@4.5.1'


def read_glb(path):
    data = pathlib.Path(path).read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20 + size]), data[28 + size:]


def write_glb(path, gltf, binary):
    gltf['buffers'][0]['byteLength'] = len(binary)
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    pathlib.Path(path).write_bytes(
        struct.pack('<IIIII', 0x46546C67, 2, 28 + len(text) + len(binary), len(text), 0x4E4F534A)
        + text + struct.pack('<II', len(binary), 0x004E4942) + binary)


def preserve_linear_channels(source, packed):
    """Keep the giant guardian's translations and scales as floats.

    Meshopt high's 12-bit exponential filter moves its bones by over a millimetre.
    The guardian's single pose is tiny; keep these few outputs lossless.
    """
    raw, raw_bin = read_glb(source)
    gltf, binary = read_glb(packed)
    binary = bytearray(binary)

    def channels(doc):
        return {(clip['name'], doc['nodes'][c['target']['node']]['name'], c['target']['path']):
                clip['samplers'][c['sampler']]['output']
                for clip in doc['animations'] for c in clip['channels']
                if c['target']['path'] in ('translation', 'scale')}

    raw_channels, packed_channels = channels(raw), channels(gltf)
    assert raw_channels.keys() == packed_channels.keys()
    outputs = {}
    for key, index in packed_channels.items():
        a = raw['accessors'][raw_channels[key]]
        b = gltf['accessors'][index]
        assert a['componentType'] == b['componentType'] == 5126 and a['type'] == b['type'] == 'VEC3'
        assert a['count'] == b['count']
        view = raw['bufferViews'][a['bufferView']]
        assert view.get('byteStride', 12) == 12
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        value = raw_bin[start:start + a['count'] * 12]
        if index in outputs:
            assert outputs[index] == value
        outputs[index] = value

    # Reconstruct each affected buffer view from the original decoded values.
    # Other mesh and clip streams retain their Meshopt compression.
    views = {gltf['accessors'][i]['bufferView'] for i in outputs}
    for index in sorted(views):
        view = gltf['bufferViews'][index]
        extension = view['extensions']['EXT_meshopt_compression']
        assert extension['filter'] == 'EXPONENTIAL' and extension['byteStride'] == 12
        contents = bytearray(view['byteLength'])
        for i, a in enumerate(gltf['accessors']):
            if a.get('bufferView') == index:
                start = a.get('byteOffset', 0)
                value = outputs[i]
                contents[start:start + len(value)] = value
        view.update(buffer=0, byteOffset=len(binary))
        del view['extensions']['EXT_meshopt_compression']
        if not view['extensions']:
            del view['extensions']
        binary.extend(contents)
    write_glb(packed, gltf, binary)


def finish_glb(path, *, animated=True, pack=False, position_bits=14, preserve_linear=False):
    """Thin animated clips (or pack a static place), then apply pinned Meshopt high."""
    path = pathlib.Path(path).resolve()
    with tempfile.TemporaryDirectory(dir=path.parent) as temp:
        source = path
        if animated or pack:
            source = pathlib.Path(temp) / 'slim.glb'
            script = 'slim.py' if animated else 'pack.py'
            subprocess.run(['uv', 'run', '--no-project', '--with', 'numpy==2.2.6', 'python', '-I',
                            str(TOOLS / script), str(path), str(source)], check=True)
        output = pathlib.Path(temp) / 'packed.glb'
        subprocess.run(f'{CLI} meshopt "{source}" "{output}" --level high --quantize-position {position_bits}',
                       shell=True, check=True)
        if preserve_linear:
            preserve_linear_channels(source, output)
        output.replace(path)
