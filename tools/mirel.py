"""Builds public/mirel.glb: Captain Mirel, the island's old sea captain, asleep on the shore until its fire comes back;
our own Tripo model moved here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/mirel.py -- mirel-rigged.glb public/mirel.glb

- mirel-rigged.glb: the rigged Mirel from Tripo Studio (rigged model from base 01a2b418-478c-7354-a4e8-1b9de703b837, made
  from our own four views of the accepted picture of the folk, without her ship's wheel, Mixamo skeleton), exported as
  GLB and decoded from Meshopt first: npx @gltf-transform/cli copy mirel-rigged.meshopt.glb mirel-rigged.glb

A person: one skinned body `MirelBody` (one material, at most 8 000 triangles), the scan's own eyes, and her motions:
Statue (asleep where the dark caught her, looking out to sea, a hand on her hip; the game greys her), Wake (she lifts
her chin, rolls her shoulders and smiles), Idle (straight-backed, weight on her good leg, hands behind her back), Talk
(an old captain's slow telling, one hand turning), Point (her arm out to the sea, the other on her hip), Laugh (head
back, a hand on her belly) and Walk (a firm walk on her peg). Her height is in the extras `mirel`.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but, gait  # noqa: E402
from finish_glb import finish_glb  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
TRIANGLES = 7200


def prepare(fig):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(fig.body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(fig.body.data)
    bm.free()
    fig.thin(TRIANGLES)


fig = Figure(SOURCE, 'Mirel', triangles=99999, prepare=prepare)
STAND = dict(lean=-2, neck=-4, left=(4, -22, 4), right=(4, -22, 4), elbows=(-16, -16), curl=(20, 20))
BEHIND = but(STAND, left=(-30, -8, 30), right=(-30, -8, 30), elbows=(-70, -70), curl=(40, 40))
HIP = dict(left=(10, -40, -20), elbows=(-110, -16))
POINT = but(STAND, right=(80, -10, 10), left=HIP['left'], elbows=(-110, -6), curl=(10, 30), look=-14, neck=-8)
fig.clip('Statue', 2.0, [(0, but(STAND, neck=-12, look=-24, **HIP))], loop=True)
fig.clip('Wake', 2.4, [(0, but(STAND, neck=-12, look=-24, **HIP)), (.35, but(STAND, neck=-18, lean=-8, left=(20, -60, 0), right=(20, -60, 0))),
                       (.7, but(STAND, neck=-6, look=8)), (1, BEHIND)])
fig.clip('Idle', 3.2, [(0, BEHIND), (.33, but(BEHIND, look=12, neck=-6)), (.66, but(BEHIND, look=-10, lean=-4))], loop=True)
fig.clip('Talk', 2.4, [(0, but(STAND, left=(30, -10, 20), elbows=(-60, -16), curl=(20, 20))),
                       (.33, but(STAND, left=(36, -6, 26), elbows=(-74, -16), roll=(40, 0), nod=6)),
                       (.66, but(STAND, left=(28, -12, 18), elbows=(-56, -16), nod=-3, look=6))], loop=True)
fig.clip('Point', 1.8, [(0, STAND), (.35, POINT), (.8, but(POINT, right=(84, -12, 8))), (1, POINT)])
fig.clip('Laugh', 1.6, [(0, STAND), (.25, but(STAND, lean=-12, neck=-18, left=(30, -10, 40), elbows=(-90, -16))),
                        (.5, but(STAND, lean=-8, neck=-12, left=(30, -10, 40), elbows=(-90, -16))),
                        (.75, but(STAND, lean=-14, neck=-20, left=(30, -10, 40), elbows=(-90, -16))), (1, STAND)])
gait(fig, 'Walk', 1.2, .3, .07, 4, .02, 18, .025, 6, -20, arms=(8, -20, 0), curl=(30, 30))
fig.write(OUT, 'mirel', {'tall': 1.75}, texture=1024, quality=84)
finish_glb(OUT)                                          # slimmed clips, Meshopt high: as the other cast
