"""Paints the old painted face out of a hero's skin texture and puts the new texture into its GLB.

uv run --no-project --with numpy --with opencv-python-headless python -I tools/skin.py <in.glb> <mask.png> <out.glb>

mask.png (tools/faces.py mask) marks the texels of the painted eyes, brows and mouth that public/faces.glb covers;
they are filled from the skin round them (OpenCV inpainting). Only the image changes: every other byte of the file is
kept, the views after the image move by the change in its size.
"""
import json
import pathlib
import struct
import sys

import cv2
import numpy as np

source, mask_path, out = sys.argv[1:4]
data = pathlib.Path(source).read_bytes()
size = struct.unpack('<I', data[12:16])[0]
gltf = json.loads(data[20:20 + size])
binary = bytearray(data[28 + size:])
image = gltf['images'][0]
view = gltf['bufferViews'][image['bufferView']]
start, length = view.get('byteOffset', 0), view['byteLength']
picture = cv2.imdecode(np.frombuffer(binary[start:start + length], np.uint8), cv2.IMREAD_COLOR)
marks = cv2.imread(mask_path, cv2.IMREAD_GRAYSCALE)
marks = cv2.resize(marks, (picture.shape[1], picture.shape[0]), interpolation=cv2.INTER_NEAREST)
marks = cv2.morphologyEx(marks, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
marks = cv2.dilate(marks, np.ones((3, 3), np.uint8), iterations=2)
painted = cv2.inpaint(picture, marks, 5, cv2.INPAINT_TELEA)
# A soft blend at the edge, so no ring shows where the old paint was.
soft = cv2.GaussianBlur(marks.astype(np.float32) / 255, (7, 7), 0)[..., None]
filled = cv2.GaussianBlur(painted, (5, 5), 0)
painted = (picture * (1 - soft) + filled * soft).astype(np.uint8)
ok, jpeg = cv2.imencode('.jpg', painted, [cv2.IMWRITE_JPEG_QUALITY, 92])
jpeg = jpeg.tobytes()
pad = (-len(jpeg)) % 4
jpeg += b'\0' * pad
shift = len(jpeg) - length
binary[start:start + length] = jpeg
view['byteLength'] = len(jpeg) - pad
buffer0 = view.get('buffer', 0)
for other in gltf['bufferViews']:
    if other is view:
        continue
    if other.get('buffer', 0) == buffer0 and other.get('byteOffset', 0) > start:
        other['byteOffset'] += shift
    ext = other.get('extensions', {}).get('EXT_meshopt_compression')
    if ext and ext.get('buffer', 0) == buffer0 and ext.get('byteOffset', 0) > start:
        ext['byteOffset'] += shift
gltf['buffers'][buffer0]['byteLength'] = len(binary)
text = json.dumps(gltf, separators=(',', ':')).encode()
text += b' ' * ((-len(text)) % 4)
binary += b'\0' * ((-len(binary)) % 4)
whole = 12 + 8 + len(text) + 8 + len(binary)
pathlib.Path(out).write_bytes(struct.pack('<III', 0x46546C67, 2, whole) + struct.pack('<I', len(text)) + b'JSON' + text
                              + struct.pack('<I', len(binary)) + b'BIN\0' + bytes(binary))
cv2.imwrite(out + '.skin.png', painted)
print(out, 'image', length, '->', len(jpeg), 'bytes; marked', int((marks > 0).sum()))
