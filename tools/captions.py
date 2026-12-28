"""Cuts public/faces/<name>.webp, the small pictures of Pip, Dorn and Mirel beside their lines, out of portraits drawn
on a flat key (OpenAI image generation through Codex, each from our model as the game draws it and its accepted
picture; Pip's on magenta, as his coat is green; the others' on green):

  python tools/captions.py PORTRAITS_DIR public/faces

Each is keyed, the key's spill taken off, cropped to the head and shoulders, 160 px square, webp of 6-8 KB: as Flick's six
(tools/flick_captions.py).
"""
import os
import sys

import numpy as np
from PIL import Image

KEYS = {'pip': 'magenta', 'dorn': 'green', 'mirel': 'green'}
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
for name, key in KEYS.items():
    im = np.asarray(Image.open(f'{src}/{name}.png').convert('RGB')).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    if key == 'green':
        excess = g - np.maximum(r, b)                    # how much of the key a pixel holds beyond the others
        a = np.clip(1 - (excess - 40) / 80, 0, 1)
        im[..., 1] = np.minimum(g, np.maximum(r, b) + 10)
    else:
        excess = np.minimum(r, b) - g
        a = np.clip(1 - (excess - 60) / 80, 0, 1)
        spill = np.clip(excess, 0, None)
        im[..., 0], im[..., 2] = r - spill, b - spill
    rgba = np.dstack([im, a * 255]).astype(np.uint8)
    img = Image.fromarray(rgba, 'RGBA')
    box = img.getbbox()
    w, h = box[2] - box[0], box[3] - box[1]
    side = int(max(w, h) * 1.02)
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    sq.paste(img.crop(box), ((side - w) // 2, side - h))   # its shoulders at the bottom edge
    small = sq.resize((160, 160), Image.LANCZOS)
    for quality in range(70, 96, 2):                     # the lightest that keeps 6-8 KB of detail
        small.save(f'{out}/{name}.webp', quality=quality, method=6)
        if os.path.getsize(f'{out}/{name}.webp') >= 6000:
            break
    size = os.path.getsize(f'{out}/{name}.webp')
    assert 6000 <= size <= 8000, f'{name}: {size} bytes, not 6-8 KB'
    print(name, os.path.getsize(f'{out}/{name}.webp'))
