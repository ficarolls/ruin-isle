"""Keep some scene roots of a glb and everything they need; drop the rest and pack the binary again.
Works on Meshopt-packed files (EXT_meshopt_compression with a fallback buffer) and plain ones.
  uv run --no-project python -I tools/glb_split.py IN.glb OUT.glb root,root,...
The guardian ships in two files: guardian.glb (the still copies and the bowl, in the first picture) and
guardian-body.glb (guardian_rig with its skin and every clip, loaded on the bridge):
  python tools/glb_split.py public/guardian.glb public/guardian-body.glb guardian_rig
  python tools/glb_split.py public/guardian.glb public/guardian.glb statue_near,statue_near_phone,statue_far,bowl
"""
import json
import struct
import sys


def read(path):
    data = open(path, 'rb').read()
    size = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20 + size])
    binary = b''
    if len(data) > 20 + size:
        length = struct.unpack_from('<I', data, 20 + size)[0]
        binary = data[28 + size:28 + size + length]
    return gltf, binary


def write(path, gltf, binary):
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    binary += b'\0' * (-len(binary) % 4)
    chunks = struct.pack('<I4s', len(text), b'JSON') + text
    if binary:
        chunks += struct.pack('<I4s', len(binary), b'BIN\0') + binary
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 12 + len(chunks)) + chunks)


def split(gltf, binary, roots):
    nodes = gltf['nodes']
    keep_nodes, stack = [], [i for i in gltf['scenes'][gltf.get('scene', 0)]['nodes'] if nodes[i].get('name') in roots]
    missing = set(roots) - {nodes[i].get('name') for i in stack}
    if missing:
        raise SystemExit(f'no scene root named {", ".join(sorted(missing))}')
    while stack:
        i = stack.pop()
        if i in keep_nodes:
            continue
        keep_nodes.append(i)
        stack.extend(nodes[i].get('children', []))
    keep_nodes.sort()
    node_map = {old: new for new, old in enumerate(keep_nodes)}
    used = {'meshes': set(), 'skins': set(), 'materials': set(), 'accessors': set(), 'bufferViews': set()}
    for i in keep_nodes:
        for key, kind in (('mesh', 'meshes'), ('skin', 'skins')):
            if key in nodes[i]:
                used[kind].add(nodes[i][key])
    for m in used['meshes']:
        for p in gltf['meshes'][m]['primitives']:
            used['accessors'].update(p['attributes'].values())
            if 'indices' in p:
                used['accessors'].add(p['indices'])
            if 'material' in p:
                used['materials'].add(p['material'])
            for target in p.get('targets', []):
                used['accessors'].update(target.values())
    for s in used['skins']:
        skin = gltf['skins'][s]
        if 'inverseBindMatrices' in skin:
            used['accessors'].add(skin['inverseBindMatrices'])
    animations = []
    for anim in gltf.get('animations', []):
        channels = [c for c in anim['channels'] if c['target'].get('node') in node_map]
        if not channels:
            continue
        samplers, sampler_map = [], {}
        for c in channels:
            if c['sampler'] not in sampler_map:
                sampler_map[c['sampler']] = len(samplers)
                samplers.append(dict(anim['samplers'][c['sampler']]))
        for s in samplers:
            used['accessors'].update((s['input'], s['output']))
        animations.append({**anim, 'channels': [{**c, 'sampler': sampler_map[c['sampler']],
            'target': {**c['target'], 'node': node_map[c['target']['node']]}} for c in channels], 'samplers': samplers})
    for a in used['accessors']:
        if 'bufferView' in gltf['accessors'][a]:
            used['bufferViews'].add(gltf['accessors'][a]['bufferView'])
    maps = {kind: {old: new for new, old in enumerate(sorted(ids))} for kind, ids in used.items()}

    # Pack each buffer again with only the views still used, in their old order (4-byte aligned).
    buffers = gltf['buffers']
    packed = [bytearray() for _ in buffers]
    sizes = [0] * len(buffers)
    views = []

    def place(buffer, offset, length):
        start = sizes[buffer] + (-sizes[buffer] % 4)
        if buffer == 0 and 'uri' not in buffers[0]:
            packed[0].extend(b'\0' * (start - len(packed[0])))
            packed[0].extend(binary[offset:offset + length])
        sizes[buffer] = start + length
        return start
    for old in sorted(used['bufferViews']):
        view = json.loads(json.dumps(gltf['bufferViews'][old]))
        ext = view.get('extensions', {}).get('EXT_meshopt_compression')
        if ext:
            ext['byteOffset'] = place(ext['buffer'], ext.get('byteOffset', 0), ext['byteLength'])
        fallback = buffers[view['buffer']].get('extensions', {}).get('EXT_meshopt_compression', {}).get('fallback')
        if fallback:
            start = sizes[view['buffer']] + (-sizes[view['buffer']] % 4)
            sizes[view['buffer']] = start + view['byteLength']
            view['byteOffset'] = start
        else:
            view['byteOffset'] = place(view['buffer'], view.get('byteOffset', 0), view['byteLength'])
        views.append(view)
    out = {k: v for k, v in gltf.items() if k not in ('nodes', 'meshes', 'skins', 'materials', 'accessors', 'bufferViews',
                                                     'buffers', 'animations', 'scenes', 'scene')}
    out['buffers'] = [{**b, 'byteLength': sizes[i]} for i, b in enumerate(buffers)]
    out['bufferViews'] = views
    out['accessors'] = [{**gltf['accessors'][a], **({'bufferView': maps['bufferViews'][gltf['accessors'][a]['bufferView']]}
                         if 'bufferView' in gltf['accessors'][a] else {})} for a in sorted(used['accessors'])]
    out['materials'] = [gltf['materials'][m] for m in sorted(used['materials'])]
    meshes = []
    for m in sorted(used['meshes']):
        mesh = json.loads(json.dumps(gltf['meshes'][m]))
        for p in mesh['primitives']:
            p['attributes'] = {k: maps['accessors'][v] for k, v in p['attributes'].items()}
            if 'indices' in p:
                p['indices'] = maps['accessors'][p['indices']]
            if 'material' in p:
                p['material'] = maps['materials'][p['material']]
            p['targets'] = [{k: maps['accessors'][v] for k, v in t.items()} for t in p.get('targets', [])] or None
            if p['targets'] is None:
                del p['targets']
        meshes.append(mesh)
    out['meshes'] = meshes
    skins = []
    for s in sorted(used['skins']):
        skin = dict(gltf['skins'][s])
        skin['joints'] = [node_map[j] for j in skin['joints']]
        if 'skeleton' in skin:
            skin['skeleton'] = node_map[skin['skeleton']]
        if 'inverseBindMatrices' in skin:
            skin['inverseBindMatrices'] = maps['accessors'][skin['inverseBindMatrices']]
        skins.append(skin)
    if skins:
        out['skins'] = skins
    out_nodes = []
    for i in keep_nodes:
        node = dict(nodes[i])
        if 'children' in node:
            node['children'] = [node_map[c] for c in node['children']]
        if 'mesh' in node:
            node['mesh'] = maps['meshes'][node['mesh']]
        if 'skin' in node:
            node['skin'] = maps['skins'][node['skin']]
        out_nodes.append(node)
    out['nodes'] = out_nodes
    if animations:
        out['animations'] = animations
    scene = gltf['scenes'][gltf.get('scene', 0)]
    out['scenes'] = [{**scene, 'nodes': [node_map[i] for i in scene['nodes'] if i in node_map]}]
    out['scene'] = 0
    for key in ('meshes', 'materials', 'accessors', 'bufferViews'):
        if not out[key]:
            del out[key]
    return out, bytes(packed[0])


if __name__ == '__main__':
    source, target, roots = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
    gltf, binary = read(source)
    out, packed = split(gltf, binary, set(roots))
    write(target, out, packed)
    print(target, 'nodes', len(out['nodes']), 'clips', len(out.get('animations', [])), 'bin', len(packed))
