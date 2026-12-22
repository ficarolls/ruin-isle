"""Builds public/granny.glb: Granny Odd, the meadow's grumpy beekeeper, our own Tripo model with motions made here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/granny.py -- granny-rigged.glb public/granny.glb

- granny-rigged.glb: the rigged Granny Odd from Tripo Studio (rigged model 01a29e83-fff6-7b12-b211-3c8b107c3e78, made
  from our own four views of the accepted picture of the folk, her veil rolled up so her face shows; Mixamo skeleton), exported as GLB and decoded from
  Meshopt first: npx @gltf-transform/cli copy granny.meshopt.glb granny-rigged.glb

The file holds one skinned body `GrannyOddBody` (one material, at most 8 000 triangles) and her motions: Idle, Talk,
Shoo (she flaps both hands at you, or at her bees) and Huff (arms crossed, she looks away). Her height in the game is
in the scene's extras `granny.tall`.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]


def honey(fig):
    """Hat and apron in honey, not signal yellow: the saturated yellows lose a quarter of their colour."""
    import numpy as np
    image = fig.texture()
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = pixels[..., :3]
    top, low = rgb.max(-1), rgb.min(-1)
    sat = (top - low) / np.maximum(top, 1e-4)
    yellow = (rgb[..., 0] >= rgb[..., 1]) & (rgb[..., 1] > rgb[..., 2] + .15) & (sat > .45) & (rgb[..., 1] > .45)
    luma = (rgb @ np.array([.3, .59, .11], dtype=np.float32))[..., None]
    rgb[yellow] = (rgb * .72 + luma * .22 + np.array([.04, .02, 0], dtype=np.float32))[yellow]
    image.pixels[:] = pixels.ravel()
    image.update()
    print('HONEY', int(yellow.sum()), 'pixels')


fig = Figure(SOURCE, 'GrannyOdd', triangles=7800, prepare=honey)

# She stands planted, hands folded on her apron, chin up: she has opinions.
STAND = dict(lean=4, neck=-10, left=(30, -12, 44), right=(30, -12, 44), elbows=(-64, -64), curl=(30, 30), drop=.006)
fig.clip('Idle', 4, [
    (0, STAND),
    (.3, but(STAND, tilt=3, look=-8, drop=.01)),
    (.55, but(STAND, tilt=-2, look=10, neck=-6)),
    (.8, but(STAND, tilt=1, look=0, lean=8, drop=.012)),
], loop=True)

# Talking: one hand up and wagging, the head nodding into each word.
SAY = dict(lean=4, neck=-6, left=(14, -14, 18), right=(56, 6, 12), elbows=(-38, -74), roll=(0, 30), curl=(24, 40), thumbs=(0, 20))
fig.clip('Talk', 2.4, [
    (0, SAY),
    (.18, but(SAY, nod=8, right=(60, 8, 18), elbows=(-38, -84), look=4)),
    (.36, but(SAY, nod=-4, right=(52, 4, 6), elbows=(-38, -66), look=-3)),
    (.54, but(SAY, nod=9, right=(62, 10, 20), elbows=(-38, -86), tilt=2)),
    (.75, but(SAY, nod=-2, right=(54, 6, 10), elbows=(-38, -70), tilt=-1, look=6)),
], loop=True)

# Shoo: both hands forward, flapping down from the wrist, leaning in.
SHOO = dict(lean=14, neck=-14, left=(58, 4, 14), right=(58, 4, 14), elbows=(-34, -34), curl=(4, 4), drop=.01)
fig.clip('Shoo', 1.6, [
    (0, STAND),
    (.18, but(SHOO, wrists=(-40, -40))),
    (.32, but(SHOO, wrists=(30, 30), lean=16)),
    (.46, but(SHOO, wrists=(-40, -40))),
    (.6, but(SHOO, wrists=(30, 30), lean=16)),
    (.8, but(SHOO, wrists=(-20, -20), lean=10)),
    (1, STAND),
])

# Huff: arms crossed high on her chest, chin up, she turns her face away.
CROSS = dict(lean=-4, neck=-14, look=-34, left=(62, -4, 70), right=(60, -2, 76), elbows=(-102, -100), curl=(30, 30), drop=.004)
fig.clip('Huff', 3, [
    (0, STAND),
    (.2, CROSS),
    (.5, but(CROSS, look=-40, tilt=3)),
    (.8, but(CROSS, look=-30, neck=-18)),
    (1, CROSS),
])

fig.write(OUT, 'granny', {'tall': 1.45})
