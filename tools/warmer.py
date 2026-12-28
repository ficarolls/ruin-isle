"""Builds public/villager-warmer.glb: the Warmer, the Hearth's stout woman in a headscarf and a brown apron, who was
warming her hands at the fire when it went out; our own Tripo model moved here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/warmer.py -- warmer-rigged.glb public/villager-warmer.glb

- warmer-rigged.glb: the rigged Warmer from Tripo Studio (rigged model from base 01a2b190-c574-7030-b269-7aacd7e5d188,
  made from our own four views of the accepted sheet of the villagers, Mixamo skeleton), exported as GLB and decoded
  from Meshopt first: npx @gltf-transform/cli copy warmer-rigged.meshopt.glb warmer-rigged.glb

A villager: one skinned body `WarmerBody` (one material, a 1024 texture, at most 4 000 triangles, at most 40 bones) with
eyes of her own (tools/folk.py), and her motions: stone (one frame: bent to the fire, both hands held out to it; the
game greys her), warm (she rubs her hands and holds them to the fire again, rocking a little), greet (she turns head
and shoulders to him and nods). Her height is in the scene's extras `warmer`.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but  # noqa: E402
from finish_glb import finish_glb  # noqa: E402
from folk import blink, eyes, slim, tint, wrap  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
TRIANGLES = 3500                                         # the eyes and lids bring about 450 more: 4 000 in all


def prepare(fig):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(fig.body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(fig.body.data)
    bm.free()
    fig.thin(TRIANGLES)
    slim(fig)
    eyes(fig)
    # Red with cold: her nose, her cheeks and her fingers.
    from mathutils import Vector
    (l, r), g = fig.eye_at, fig.eye_gap
    mid = (l + r) / 2
    spots = [(mid + Vector((.3 * g, 0, -.55 * g)), .32 * g), (l + Vector((0, .2 * g, -.75 * g)), .36 * g), (r + Vector((0, -.2 * g, -.75 * g)), .36 * g)]

    def cold(centre, groups):
        face = max(math.exp(-((centre - at).length / size) ** 2) for at, size in spots)
        hands = sum(w for n, w in groups.items() if 'HandIndex' in n or 'HandMiddle' in n or 'HandThumb' in n)
        return min(1.0, .26 * face + .45 * hands)
    # The scan's cheeks carry scratches that a 1024 texture shows: smoothed first, then flushed.
    skin = lambda centre, groups: .9 * max(math.exp(-((centre - at).length / (size * 1.6)) ** 2) for at, size in spots[1:])
    tint(fig, skin, (1, 1, 1), blur=5)
    tint(fig, cold, (1.0, .66, .62))


fig = Figure(SOURCE, 'Warmer', triangles=99999, prepare=prepare)
wrap(fig)
STAND = dict(lean=3, neck=-2, left=(6, -30, 4), right=(6, -30, 4), elbows=(-16, -16), curl=(16, 16))
# Bent to the fire, both hands held out to it, palms to the flames, fingers a little spread.
FIRE = dict(lean=20, neck=6, nod=-6, left=(52, -10, 44), right=(52, -10, 44), elbows=(-44, -44), wrists=(34, 34), roll=(-20, -20),
            curl=(6, 6), drop=.02, knees=(4, 4))
# Rubbing: the hands come together in front of her.
RUB = but(FIRE, left=(54, -10, 40), right=(54, -10, 40), elbows=(-60, -60), wrists=(0, 0), roll=(30, 30), curl=(20, 20))

fig.clip('stone', 1 / 30, [(0, FIRE)])
fig.clip('warm', 5.0, [
    (0, FIRE),
    (.2, but(FIRE, lean=22, tilt=2)),
    (.3, but(RUB, tilt=1)),
    (.38, but(RUB, left=(56, -10, 44), right=(52, -10, 36))),
    (.46, but(RUB, left=(52, -10, 36), right=(56, -10, 44))),
    (.54, but(RUB, left=(56, -10, 44), right=(52, -10, 36))),
    *blink(.62, 5.0, RUB),
    (.7, but(FIRE, lean=19, tilt=-2)),
    (.85, but(FIRE, lean=21, look=6)),
], loop=True)
fig.clip('greet', 3.0, [
    (0, FIRE),
    (.3, but(STAND, twist=24, look=26, lean=6)),
    *blink(.47, 3.0, but(STAND, twist=26, look=28, nod=14, lean=8)),
    (.6, but(STAND, twist=26, look=28, nod=0, lean=6)),
    (1, but(STAND, twist=24, look=26, lean=5)),
])
fig.write(OUT, 'warmer', {'tall': 1.65}, texture=1024, quality=80, fingers=True)
finish_glb(OUT)                                          # slimmed clips, Meshopt high: as the other cast
