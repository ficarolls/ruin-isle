"""Builds public/drowned.glb: the Drowned, the shore's tall figure of seaweed and ship's rope: our own Tripo model of
its body, and its diving helmet, lantern and anchor made here as clean parts.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/drowned.py -- drowned-rigged.glb public/drowned.glb

- drowned-rigged.glb: the rigged body from Tripo Studio (rigged model from base 01a2b3f9-53aa-72fb-b7da-c368f5bc7fa5,
  made from our own four views of the accepted picture of the new foes without helmet, lantern and anchor, Mixamo
  skeleton), exported as GLB and decoded from Meshopt first: npx @gltf-transform/cli copy drowned-rigged.meshopt.glb
  drowned-rigged.glb

What is made here: round its bone face a rusty diving helmet with a round brass-rimmed window, the face seen through
it, a collar on its shoulders; in its left hand a pole with a soft-looking lantern on a hook (its glass `_sick`: the
lure, violet); in its right a chain ending in an anchor. Its eyes, dark holes in the bone, carry `_eyes`. Motions:
Idle (it sways, the lantern bobbing), Walk (a slow shamble; the game moves it), Lure (the lantern held out), Swing (the
anchor whirled round and down), Pull (the chain thrown and hauled back), Hurt, Thrown and Death (it slumps). Blow table
and height in the scene's extras `drowned`.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import M, Figure, but, gait  # noqa: E402
from finish_glb import finish_glb  # noqa: E402
from folk import free_squares  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
TRIANGLES = 2100
COLOURS = {'rust': (.34, .26, .21), 'brass': (.5, .42, .3), 'iron': (.26, .26, .29), 'wood': (.38, .27, .19), 'lure': (.7, .52, .98)}


def parts(fig):
    body, rig = fig.body, fig.rig
    image = fig.texture()
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    spots = {}
    for (y, x), (name, rgb) in zip(free_squares(body, image, 64, len(COLOURS)), COLOURS.items()):
        px[y + 8:y + 56, x + 8:x + 56, :3] = rgb
        spots[name] = ((x + 32) / w, (y + 32) / h)
    image.pixels[:] = px.ravel()
    image.update()
    at = lambda n: rig.matrix_world @ fig.bones[M + n].head_local
    head, neck = at('Head'), at('Neck')
    top = max((body.matrix_world @ v.co).z for v in body.data.vertices)
    lh, rh = at('LeftHand'), at('RightHand')
    bm = bmesh.new()
    bm.from_mesh(body.data)
    uv = bm.loops.layers.uv.active
    deform = bm.verts.layers.deform.active
    sick = bm.verts.layers.float.new('_sick')
    gi = {g.name: g.index for g in body.vertex_groups}

    def lathe(c, axis, profile, n, spot, bone, lure=0.0, caps=(True, True), ring=False):
        """caps: close its start and its end; ring: join its last row to its first (a ring), no caps."""
        axis = Vector(axis).normalized()
        a = axis.cross(Vector((0, 0, 1)) if abs(axis.z) < .9 else Vector((1, 0, 0))).normalized()
        b = axis.cross(a)
        rows = [[bm.verts.new(c + axis * s + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * r) for k in range(n)] for s, r in profile]
        faces = []
        for r0, r1 in zip(rows, rows[1:]):
            for k in range(n):
                faces.append(bm.faces.new((r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k])))
        if ring:
            for k in range(n):
                faces.append(bm.faces.new((rows[-1][k], rows[-1][(k + 1) % n], rows[0][(k + 1) % n], rows[0][k])))
        else:
            faces += [bm.faces.new(list(reversed(rows[0])))] if caps[0] else []
            faces += [bm.faces.new(rows[-1])] if caps[1] else []
        for f in faces:
            for loop in f.loops:
                loop[uv].uv = spots[spot]
        for row in rows:
            for v in row:
                v[deform][gi[M + bone]] = 1.0
                v[sick] = lure

    # The helmet: a rusty dome round the head, open at its front window (a brass ring), the bone face seen through it.
    # The figure looks down +X here: F is ahead, X to its left.
    F, X = Vector((1, 0, 0)), Vector((0, 1, 0))
    r = (top - head.z) * 1.05
    hc = head + Vector((0, 0, (top - head.z) * .2)) - F * .01
    dome = [(r * t, r * math.sqrt(max(1 - t * t, 0)) * (1 + .06 * math.cos(9 * t))) for t in (-.98, -.8, -.5, -.15, .2, .5, .78)]
    lathe(hc, F, dome, 12, 'rust', 'Head', caps=(True, False))   # one round dome, open at its front: the window
    lathe(hc + F * r * .78, F, [(-.02, r * .58), (-.02, r * .72), (.03, r * .74), (.03, r * .6)], 12, 'brass', 'Head', ring=True)
    lathe(neck - Vector((0, 0, .08)), (0, 0, 1), [(0, r * 1.0), (.04, r * 1.15), (.07, r * .95)], 12, 'rust', 'Neck', caps=(False, False))
    # The pole and the lantern (left hand).
    pole_top = lh + Vector((.18, .05, .95))
    lathe(lh - Vector((.05, 0, .35)), pole_top - (lh - Vector((.05, 0, .35))), [(0, .022), ((pole_top - lh).length + .35, .018)], 5, 'wood', 'LeftHand')
    lantern = pole_top + Vector((.2, 0, -.2))
    lathe(pole_top, (1, 0, -.4), [(0, .015), (.22, .012)], 4, 'wood', 'LeftHand')
    lathe(lantern + Vector((0, 0, .08)), (0, 0, 1), [(0, .07), (.03, .075), (.06, .015)], 6, 'brass', 'LeftHand')
    lathe(lantern - Vector((0, 0, .08)), (0, 0, 1), [(0, .055), (.02, .07), (.15, .07), (.17, .055)], 6, 'lure', 'LeftHand', lure=1.0)
    lathe(lantern - Vector((0, 0, .11)), (0, 0, 1), [(0, .0), (.03, .065), (.04, .0)], 6, 'brass', 'LeftHand')
    # The chain and anchor (right hand).
    for k in range(4):
        p = rh + Vector((.02, -.02, -.05 - .1 * k))
        lathe(p, (0, 0, 1) if k % 2 else (1, 0, 0), [(-.012, .035), (0, .045), (.012, .035)], 6, 'iron', 'RightHand')
    anchor = rh + Vector((.02, -.02, -.45))
    lathe(anchor, (0, 0, -1), [(0, .03), (.3, .03)], 6, 'iron', 'RightHand')
    lathe(anchor - Vector((0, 0, .3)), (0, 1, .5), [(0, .03), (.2, .035)], 5, 'iron', 'RightHand')
    lathe(anchor - Vector((0, 0, .3)), (0, -1, .5), [(0, .03), (.2, .035)], 5, 'iron', 'RightHand')
    lathe(anchor - Vector((0, .13, .02)), (0, 1, 0), [(0, .02), (.26, .02)], 5, 'iron', 'RightHand')
    bm.to_mesh(body.data)
    bm.free()


def prepare(fig):
    bm = bmesh.new()
    bm.from_mesh(fig.body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(fig.body.data)
    bm.free()
    fig.thin(TRIANGLES)
    parts(fig)
    # Its eyes: the dark holes in its bone face.
    body = fig.body
    image = fig.texture()
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    uvl = body.data.uv_layers.active.data
    head = fig.rig.matrix_world @ fig.bones[M + 'Head'].head_local
    eyes = body.data.attributes.new('_eyes', 'FLOAT', 'POINT')
    seen = set()
    for loop in body.data.loops:
        v = body.data.vertices[loop.vertex_index]
        if loop.vertex_index in seen:
            continue
        seen.add(loop.vertex_index)
        u = uvl[loop.index].uv
        c = px[int(u[1] % 1 * (h - 1)), int(u[0] % 1 * (w - 1)), :3]
        eyes.data[v.index].value = float(c.max() < .15 and v.co.z > head.z and v.co.x > head.x)


fig = Figure(SOURCE, 'Drowned', triangles=99999, prepare=prepare)
STAND = dict(lean=6, neck=4, left=(10, -20, 6), right=(4, -24, 4), elbows=(-30, -14), curl=(50, 60))
LURE = but(STAND, left=(60, -10, 10), elbows=(-20, -14), neck=-4, lean=10)
fig.clip('Idle', 2.6, [(0, STAND), (.5, but(STAND, lean=9, tilt=4, neck=6, drop=.01))], loop=True)
gait(fig, 'Walk', 1.6, .22, .05, 10, .02, 14, .02, 6, -26, arms=(10, -20, 4), curl=(50, 60))
fig.clip('Lure', 3.0, [(0, LURE), (.5, but(LURE, left=(66, -6, 14), tilt=-3))], loop=True)
fig.clip('Swing', 1.6, [(0, STAND), (.35, but(STAND, right=(60, 60, -40), elbows=(-30, -20), twist=-30, lean=0)),
                        (.55, but(STAND, right=(110, 20, 60), elbows=(-30, -10), twist=30, lean=14)),
                        (.7, but(STAND, right=(40, -10, 40), elbows=(-30, -10), twist=20, lean=18)), (1, STAND)], hit=.6, done=.72, end=.95)
fig.clip('Pull', 1.4, [(0, STAND), (.3, but(STAND, right=(90, -10, 10), elbows=(-30, 0), lean=16)),
                       (.5, but(STAND, right=(30, -20, 20), elbows=(-30, -100), lean=-10)), (1, STAND)], hit=.32, done=.5, end=.9)
fig.clip('Hurt', .6, [(0, STAND), (.3, but(STAND, lean=-16, tilt=10, neck=-14)), (1, STAND)])
fig.clip('Thrown', 1.2, [(0, STAND), (.4, but(STAND, lean=-60, drop=.3, guard=False)), (1, but(STAND, lean=-85, drop=.75, guard=False))])
fig.clip('Death', 1.8, [(0, STAND), (.5, but(STAND, lean=40, tilt=15, neck=30, drop=.3, knees=(20, 20))), (1, but(STAND, lean=70, neck=30, drop=.7, knees=(40, 40), guard=False))])
fig.write(OUT, 'drowned', {'tall': 2.1}, texture=512, quality=80, quantize=True)
finish_glb(OUT)                                          # slimmed clips, Meshopt high: as the other cast
