"""Cuts public/flick/<mood>.webp, the six pictures of Flick for the lines he says, out of six portraits drawn on a flat
green key (OpenAI image generation through Codex, each an edit of the accepted picture of Flick):

  python tools/flick_captions.py PORTRAITS_DIR public/flick

Each is keyed, its green spill taken off, cropped to him, 160 px square, webp. isle-talk names: idle, laugh, shout,
scared, sad, proud.
"""
import os
import sys

import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
for m in ('idle', 'laugh', 'shout', 'scared', 'sad', 'proud'):
    im = np.asarray(Image.open(f'{src}/{m}.png').convert('RGB')).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    green = g - np.maximum(r, b)                        # how green a pixel is beyond the others
    a = np.clip(1 - (green - 40) / 80, 0, 1)
    spill = np.clip(green, 0, None) * (a > 0)
    im[..., 1] = np.minimum(g, np.maximum(r, b) + 10)   # take the green spill off the edges
    rgba = np.dstack([im, a * 255]).astype(np.uint8)
    img = Image.fromarray(rgba, 'RGBA')
    box = img.getbbox()
    w, h = box[2] - box[0], box[3] - box[1]; side = int(max(w, h) * 1.04)
    cx, cy = (box[0] + box[2]) // 2, (box[1] + box[3]) // 2
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0)); sq.paste(img.crop(box), ((side - w) // 2, (side - h) // 2))
    sq = sq.resize((160, 160), Image.LANCZOS)
    sq.save(f'{out}/{m}.webp', quality=80, method=6)
    print(m, os.path.getsize(f'{out}/{m}.webp'))
