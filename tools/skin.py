"""Paints the old painted face out of a hero's skin texture and puts the new texture into its GLB.

uv run --no-project --with numpy --with opencv-python-headless python -I tools/skin.py <in.glb> <face.npz> <out.glb> [jpeg quality, 92]

face.npz (tools/faces.py mask) gives, for each texel of the face's skin, where it lies on the face (y, z) and whether
it lies under a painted eye, brow or mouth that public/faces.glb covers. Those are filled on the face itself, from the
skin round them (OpenCV inpainting on a picture of the face seen from the front): the texture cuts a face into many
islands, and filling in the texture would pull in the colours of the hair and the cloak beside them. Only the image
changes: every other byte of the file is kept; the views after the image move by the change in its size.

It records the new image's SHA-256 under the out file's name in tools/skin.json: npm test (test/faces.test.js) checks
public/hero.glb and public/keeper.glb against it, so a merge that brings back an unfilled texture is caught.
"""
import hashlib
import json
import pathlib
import struct
import sys

import cv2
import numpy as np

source, face_path, out = sys.argv[1:4]
quality = int(sys.argv[4]) if len(sys.argv) > 4 else 92
data = pathlib.Path(source).read_bytes()
size = struct.unpack('<I', data[12:16])[0]
gltf = json.loads(data[20:20 + size])
binary = bytearray(data[28 + size:])
image = gltf['images'][0]
view = gltf['bufferViews'][image['bufferView']]
start, length = view.get('byteOffset', 0), view['byteLength']
picture = cv2.imdecode(np.frombuffer(binary[start:start + length], np.uint8), cv2.IMREAD_COLOR)
face = np.load(face_path)
tx, ty, fy, fz, inside = face['tx'], face['ty'], face['fy'], face['fz'], face['inside'].astype(bool)
scale = picture.shape[1] / face['size'][0]
tx, ty = np.clip((tx * scale).astype(int), 0, picture.shape[1] - 1), np.clip((ty * scale).astype(int), 0, picture.shape[0] - 1)

# The face seen from the front, a texel's colour at its place; the holes where the paint was are filled there.
step = .00035
gx = ((fy - fy.min()) / step).astype(int)
gz = ((fz.max() - fz) / step).astype(int)
canvas = np.zeros((gz.max() + 1, gx.max() + 1, 3), np.float32)
weight = np.zeros(canvas.shape[:2], np.float32)
# Only skin feeds the fill: not the hair, the scarf or the cloak beside the face.
colour = picture[ty, tx].astype(np.float32)
light = colour.mean(axis=1)
skinlike = (colour[:, 2] > colour[:, 1] * 1.08) & (colour[:, 1] > colour[:, 0] * 1.15) & (light > np.median(light[~inside]) * .82)
keep = ~inside & skinlike
np.add.at(canvas, (gz[keep], gx[keep]), picture[ty[keep], tx[keep]].astype(np.float32))
np.add.at(weight, (gz[keep], gx[keep]), 1)
known = weight > 0
canvas[known] /= weight[known][:, None]
holes = (~known).astype(np.uint8) * 255
filled = cv2.inpaint(np.clip(canvas, 0, 255).astype(np.uint8), holes, 9, cv2.INPAINT_TELEA)
filled = cv2.GaussianBlur(filled, (0, 0), 2.2)
painted = picture.copy()
painted[ty[inside], tx[inside]] = filled[gz[inside], gx[inside]]
# A little red on the cheeks and the nose, in the face's own place (blush: y across, z up, radius, strength).
blush = [b for b in (face['blush'] if 'blush' in face.files else [])]
for by, bz, br, k in blush:
    d = np.sqrt((fy - by) ** 2 + (fz - bz) ** 2)
    w = (np.clip(1 - d / br, 0, 1) ** 1.6 * k)[:, None]
    texel = painted[ty, tx].astype(np.float32)
    rosy = texel * np.array([.90, .92, 1.10])                # BGR: a touch of red, a little less yellow
    painted[ty, tx] = np.clip(texel * (1 - w) + rosy * w, 0, 255).astype(np.uint8)
ok, jpeg = cv2.imencode('.jpg', painted, [cv2.IMWRITE_JPEG_QUALITY, quality])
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
marks = pathlib.Path(__file__).with_name('skin.json')
known_marks = json.loads(marks.read_text()) if marks.exists() else {}
known_marks[pathlib.Path(out).name] = hashlib.sha256(jpeg[:len(jpeg) - pad]).hexdigest()
marks.write_text(json.dumps(known_marks, indent=2, sort_keys=True) + '\n')
cv2.imwrite(out + '.skin.png', painted)
cv2.imwrite(out + '.face.png', filled)
print(out, 'image', length, '->', len(jpeg), 'bytes; repainted', int(inside.sum()), 'texels')
