"""The guardian as ONE skinned stone statue: the Blender half of public/guardian-body.glb (tools/guardian_body.mjs is
the other half: it packs what this writes into the game's file).

Runs inside Blender 5.1, without a window. Three steps, each its own run:

  blender -b --factory-startup --python-exit-code 1 -P tools/guardian_body.py -- body SCULPT.glb PLATES.glb BODY.blend [TRIS]
  blender -b BODY.blend --python-exit-code 1 -P tools/guardian_body.py -- dump PLATES.glb OUT_DIR
  blender -b BODY.blend --python-exit-code 1 -P tools/guardian_body.py -- death L|R OUT_DIR

- SCULPT.glb: the standing Tripo sculpt of the colossus (colossus-standing.glb, about 300 000 triangles, untextured).
- PLATES.glb: the last guardian-body.glb of the plate statue: guardian_rig, its 35 clips (tools/guardian_anim.py) and
  the 27 plates `guardian_body` with `_PIECE`. It is in git: `git show 263a28bd:public/guardian-body.glb > plates.glb`.
  Meshopt input is decoded first (npx -y @gltf-transform/cli@4.5.1 copy, to plates-raw.glb beside the output).
- `body` writes BODY.blend: the rig with every clip as an action, `stone_body` (the sculpt cut down to TRIS triangles,
  26 000 by default, weights by heat from a voxel copy, sharpened so stone bends only at the joints, then unposed from
  the sculpt's stance `Stand` into the rig's rest), the `cav` attribute (-1 ridge .. +1 crack floor, measured on the
  full sculpt and carried to the body in the Stand pose), sharp edges at 32 degrees; `sculpt_high` hidden beside it.
- `dump` writes OUT_DIR/*.bin and meta.json for guardian_body.mjs: the body at rest, split where its facets are sharp,
  4 weights a vertex (the shoulders smoothed over a hand's width; a new joint `mantle_back_spring` takes a share of the
  chest on the back cape), `cav`, `piece` (the old plate each point lies in, from PLATES: the rules' parts, hits and
  the end find their places by it), and the three great breaks built on the body itself (`code`, `chunk`, `glow`):
  the body is first cut along their planes (plane_cuts), so a break's edge on the skin is a straight line and what lies
  under it is flat fresh stone (the cape's and the shins' skin laid flat onto their planes, the forearm's caps filled
  in the elbow's and the wrist's cuts).
- `death` writes OUT_DIR/death-L.glb or death-R.glb (the rig with the one clip DeathL or DeathR), death-L.json (marks,
  the head's resting place) and death-L.blend: he topples to that side as one body and settles flat on his back.

The whole build (S, P: the sculpt and the plates; W a work folder outside public/):
  blender ... -- body S P W/body.blend
  blender -b W/body.blend ... -- dump P W/body
  blender -b W/body.blend ... -- death L W/death
  blender -b W/body.blend ... -- death R W/death
  npx -y -p meshoptimizer@1.3.0 node tools/guardian_body.mjs P W/body public/guardian-body.glb W/death/death-L.glb W/death/death-R.glb
  node tools/guardian_gait.mjs --check   (the death clips are not in the gait table; the other clips are P's, unchanged)
"""
import json
import math
import os
import pathlib
import subprocess
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.geometry import tessellate_polygon
from mathutils.kdtree import KDTree

ARGS = sys.argv[sys.argv.index('--') + 1:]
DEFORM = ['mixamorig:' + n for n in (
    'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
    'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
    'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase')]
T0 = time.time()


def say(*a):
    print('[guardian_body %5.1fs]' % (time.time() - T0), *a, flush=True)


def set_action(obj, name):
    act = bpy.data.actions[name]
    if obj.animation_data is None:
        obj.animation_data_create()
    obj.animation_data.action = act
    if act.slots:
        obj.animation_data.action_slot = act.slots[0]


def decoded(glb, beside):
    """Blender's importer does not read Meshopt: such a file is decoded first, to plates-raw.glb in `beside`."""
    with open(glb, 'rb') as f:
        head = f.read(20)
        text = f.read(int.from_bytes(head[12:16], 'little')).decode()
    if 'EXT_meshopt_compression' not in text:
        return glb
    out = str(pathlib.Path(beside) / 'plates-raw.glb')
    subprocess.run(f'npx -y @gltf-transform/cli@4.5.1 copy "{glb}" "{out}"', shell=True, check=True)
    return out


# ---------------------------------------------------------------------------------------------------------------- body
def build_body(SCULPT, PLATES, OUT, TRIS=26000):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = 30
    bpy.ops.import_scene.gltf(filepath=decoded(PLATES, os.path.dirname(os.path.abspath(OUT))))
    rig = bpy.data.objects['guardian_rig']
    for o in list(bpy.data.objects):
        if o.type == 'MESH':
            bpy.data.objects.remove(o)
    for b in rig.data.bones:
        b.use_deform = b.name in DEFORM

    # --- the sculpt in the rig's space: turned -90 degrees, 10 m tall, centred
    known = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=SCULPT, merge_vertices=True)
    new = [o for o in bpy.data.objects if o not in known]
    meshes = [o for o in new if o.type == 'MESH']
    for o in new:
        if o.type != 'MESH':
            o.select_set(False)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    high = bpy.context.view_layer.objects.active
    for o in list(high.children):
        o.parent = None
    high.parent = None
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in [o for o in new if o.type != 'MESH']:
        bpy.data.objects.remove(o)
    me = high.data
    me.transform(Matrix.Rotation(math.radians(-90), 4, 'Z'))
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    s = 10.0 / (co[:, 2].max() - co[:, 2].min())
    centre = Vector(((co[:, 0].max() + co[:, 0].min()) / 2, (co[:, 1].max() + co[:, 1].min()) / 2, co[:, 2].min()))
    me.transform(Matrix.Scale(s, 4) @ Matrix.Translation(-centre))
    me.update()
    high.name = 'sculpt_high'
    say('sculpt', len(me.polygons), 'faces, scale', round(s, 3))

    # --- clean + decimate (one closed-ish skin, silhouette kept)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.to_mesh(me)
    bm.free()
    nf = len(me.polygons)
    body = high.copy()
    body.data = me.copy()
    body.name = 'stone_body'
    body.data.name = 'stone_body'
    sc.collection.objects.link(body)
    m = body.modifiers.new('dec', 'DECIMATE')
    m.ratio = TRIS / nf
    m.use_collapse_triangulate = True
    with bpy.context.temp_override(object=body, active_object=body):
        bpy.ops.object.modifier_apply(modifier='dec')
    say('body', len(body.data.polygons), 'tris')
    for p in body.data.polygons:
        p.use_smooth = True

    # --- proxy for weights: voxel remesh of the sculpt (closed, manifold), then lighter
    proxy = high.copy()
    proxy.data = me.copy()
    proxy.name = 'weight_proxy'
    sc.collection.objects.link(proxy)
    proxy.data.remesh_voxel_size = 0.055
    proxy.data.use_remesh_fix_poles = False
    with bpy.context.temp_override(object=proxy, active_object=proxy):
        bpy.ops.object.voxel_remesh()
    say('proxy remeshed', len(proxy.data.polygons))
    m = proxy.modifiers.new('dec', 'DECIMATE')
    m.ratio = min(1.0, 70000 / len(proxy.data.polygons))
    with bpy.context.temp_override(object=proxy, active_object=proxy):
        bpy.ops.object.modifier_apply(modifier='dec')
    say('proxy', len(proxy.data.polygons))

    # --- a twin rig whose rest IS the Stand pose (the sculpt's stance), for heat weights
    set_action(rig, 'Stand')
    sc.frame_set(1)
    bind = rig.copy()
    bind.data = rig.data.copy()
    bind.name = 'bind_rig'
    sc.collection.objects.link(bind)
    bind.animation_data_clear()
    bind.matrix_world = Matrix.Identity(4)       # proxy lives in rig space (rig node scale .9 is outside)
    for pb, src in zip(bind.pose.bones, rig.pose.bones):
        pb.matrix_basis = src.matrix_basis.copy()
    bpy.ops.object.select_all(action='DESELECT')
    bind.select_set(True)
    bpy.context.view_layer.objects.active = bind
    bpy.ops.object.mode_set(mode='POSE')
    bpy.ops.pose.select_all(action='SELECT')
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for b in bind.data.bones:
        b.use_deform = b.name in DEFORM
    proxy.matrix_world = Matrix.Identity(4)
    bpy.ops.object.select_all(action='DESELECT')
    proxy.select_set(True)
    bind.select_set(True)
    bpy.context.view_layer.objects.active = bind
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    say('proxy groups', len({g.name for g in proxy.vertex_groups}))
    wsum = np.zeros(len(proxy.data.vertices))
    for v in proxy.data.vertices:
        wsum[v.index] = sum(g.weight for g in v.groups)
    say('proxy weightless verts', int((wsum < 1e-3).sum()), 'of', len(wsum))

    # --- transfer to the body, smooth, limit, normalise
    body.matrix_world = Matrix.Identity(4)
    for nme in DEFORM:
        body.vertex_groups.new(name=nme)
    dt = body.modifiers.new('dt', 'DATA_TRANSFER')
    dt.object = proxy
    dt.use_vert_data = True
    dt.data_types_verts = {'VGROUP_WEIGHTS'}
    dt.vert_mapping = 'POLYINTERP_NEAREST'
    dt.layers_vgroup_select_src = 'ALL'
    dt.layers_vgroup_select_dst = 'NAME'
    with bpy.context.temp_override(object=body, active_object=body):
        bpy.ops.object.modifier_apply(modifier='dt')
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.5, repeat=4, expand=0.0)
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    # stone bends only at joints: the rib cage (Spine1+Spine2) is one stiff part with the cape on it, and every vertex
    # goes almost wholly to its strongest bone (power SHARP), so the bend lives in a narrow band at each joint
    SHARP = 6
    gn = [g.name for g in body.vertex_groups]
    nv = len(body.data.vertices)
    Wm = np.zeros((nv, len(gn)))
    for v in body.data.vertices:
        for g in v.groups:
            Wm[v.index, g.group] = g.weight
    i1, i2 = gn.index('mixamorig:Spine1'), gn.index('mixamorig:Spine2')
    Wm[:, i2] += Wm[:, i1]
    Wm[:, i1] = 0
    Wm = Wm ** SHARP
    Wm /= np.maximum(Wm.sum(1, keepdims=True), 1e-9)
    for gi_, g in enumerate(body.vertex_groups):
        col = Wm[:, gi_]
        on = np.nonzero(col > 1e-3)[0]
        off_ = np.nonzero(col <= 1e-3)[0]
        if len(off_):
            g.remove([int(i) for i in off_])
        for i in on:
            g.add([int(i)], float(col[i]), 'REPLACE')
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.35, repeat=1, expand=0.0)
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    say('weights done (sharpened)')

    # --- un-pose the body from Stand into the rig's rest (exact inverse of linear blend skinning per vertex)
    names = [g.name for g in body.vertex_groups]
    P = {pb.name: pb.matrix @ pb.bone.matrix_local.inverted() for pb in rig.pose.bones}   # Stand, armature space
    bme = body.data
    n = len(bme.vertices)
    Ms = np.zeros((n, 4, 4))
    tot = np.zeros(n)
    for v in bme.vertices:
        for g in v.groups:
            if g.weight <= 0:
                continue
            Ms[v.index] += g.weight * np.array(P[names[g.group]])
            tot[v.index] += g.weight
    bad = tot < 1e-4
    say('verts without weight', int(bad.sum()))
    Ms[bad] = np.array(P['mixamorig:Hips'])
    co = np.empty(n * 3)
    bme.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    h = np.c_[co, np.ones(n)]
    rest = np.einsum('nij,nj->ni', np.linalg.inv(Ms), h)[:, :3]
    bme.vertices.foreach_set('co', rest.ravel())
    bme.update()
    body.parent = rig
    body.matrix_parent_inverse = Matrix.Identity(4)
    body.matrix_basis = Matrix.Identity(4)
    am = body.modifiers.new('rig', 'ARMATURE')
    am.object = rig
    am.use_deform_preserve_volume = False

    # the reference high sculpt stays (hidden) to compare the Stand pose against it
    high.parent = rig
    high.matrix_parent_inverse = Matrix.Identity(4)
    high.hide_render = True
    high.hide_set(True)
    proxy.hide_render = True
    proxy.hide_set(True)
    bind.hide_render = True
    bind.hide_set(True)

    set_action(rig, 'Stand')
    sc.frame_set(1)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = body.evaluated_get(dg)
    eco = np.array([v.co[:] for v in ev.data.vertices])
    say('Stand vs sculpt max err', float(np.abs(eco - co).max()))

    # --- harder stone: 'cav', the concavity on the full sculpt ((mean of neighbours - point) . normal / mean edge
    # length), carried to the body by its nearest sculpt points in the Stand pose (where both shapes coincide)
    bm = bmesh.new()
    bm.from_mesh(high.data)
    bm.verts.ensure_lookup_table()
    bm.normal_update()
    n = len(bm.verts)
    co = np.array([v.co[:] for v in bm.verts])
    cav = np.zeros(n)
    for v in bm.verts:
        nb = [e.other_vert(v) for e in v.link_edges]
        if not nb:
            continue
        m = sum((u.co for u in nb), Vector()) / len(nb)
        L = sum((u.co - v.co).length for u in nb) / len(nb)
        cav[v.index] = (m - v.co).dot(v.normal) / max(L, 1e-6)
    # a little smoothing on the sculpt (two passes over neighbours)
    adj = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]
    for _ in range(2):
        cav = np.array([(cav[i] * 2 + sum(cav[j] for j in adj[i])) / (2 + len(adj[i])) for i in range(n)])
    bm.free()
    s = np.percentile(np.abs(cav), 97)
    cav = np.clip(cav / max(s, 1e-6), -1, 1)
    say('cavity scale', s)
    kd = KDTree(n)
    for i, p in enumerate(co):
        kd.insert(p, i)
    kd.balance()
    set_action(rig, 'Stand')
    sc.frame_set(1)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = body.evaluated_get(dg)
    pts = [v.co.copy() for v in ev.data.vertices]
    out = np.zeros(len(pts))
    for i, p in enumerate(pts):
        near = kd.find_n(p, 10)
        ws = np.array([1.0 / (d + 0.01) for _, _, d in near])
        vs = np.array([cav[j] for _, j, _ in near])
        out[i] = (ws * vs).sum() / ws.sum()
    a = body.data.attributes.get('cav') or body.data.attributes.new('cav', 'FLOAT', 'POINT')
    a.data.foreach_set('value', out.astype(np.float32))
    say('cav on body: min %.2f max %.2f mean %.2f' % (out.min(), out.max(), out.mean()))
    # the planes read as cut facets, not as clay
    body.data.set_sharp_from_angle(angle=np.radians(32))
    rig.animation_data.action = None
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(OUT))
    say('saved', OUT)


# ---------------------------------------------------------------------------------------------------------------- dump
# The shin plates and the forearm part from the body along PLANES, cut into the body itself (bmesh bisect) before it is
# written: the skin's edge at a break is a straight line, and what lies under it is one flat face of fresh stone with a
# few straight chiselled edges, made of the cut's own vertices (skinned as the skin round it: no slit opens). Units are
# the rig's (0.9 m).
SHIN_DEPTH = .27 / .9          # how deep the shin plates are, at the front of the shin
ARM_CHISEL = math.radians(9)   # the stump's cut leans a little off square to the forearm
ARM_FACETS, ARM_LIFT = 3, .15  # the stump's face: three chiselled facets meeting at a point a little proud
CAPE_DEPTH = .42 / .9          # the cape comes off deeper: his outline is clearly slimmer after
# the cape's nine cells (Blender x0, x1, z0, z1): three columns (a shoulder blade, the spine, a shoulder blade) and
# three rows (above the hips, the small of the back, the blades); the outer cells narrower at the top, where the arms'
# stone reaches in behind the shoulders
CAPE_CELLS = [(-2.0, -.7, 5.6, 6.55), (-.7, .7, 5.6, 6.55), (.7, 2.0, 5.6, 6.55),
              (-2.0, -.7, 6.55, 7.45), (-.7, .7, 6.55, 7.45), (.7, 2.0, 6.55, 7.45),
              (-1.6, -.7, 7.45, 8.4), (-.7, .7, 7.45, 8.4), (.7, 1.6, 7.45, 8.4)]
CAPE_STEPS = (0, .18, .1, .25, .05, .2, .12, 0, .22)   # each facet's extra depth (m), cell by cell: steps of .1-.25 m
SHIN_STEPS = (0, .12, .1, 0)   # the shin's four facets: two columns, two rows
FACET_TILT = math.radians(5)   # and each facet turned a few degrees off the stone's own run

def plane_cuts(me, rig):
    """Cuts the body mesh along the breaks' planes (in place) and returns the planes for break_faces()."""
    head = lambda nm: Vector(rig.data.bones['mixamorig:' + nm].head_local[:])
    bm = bmesh.new(); bm.from_mesh(me)
    bm.verts.ensure_lookup_table()

    def cut(near, co, no):
        faces = [f for f in bm.faces if near(f.calc_center_median())]
        geom = list(set(faces) | {e for f in faces for e in f.edges} | {v for f in faces for v in f.verts})
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, dist=1e-6)
    planes = {}
    rng = np.random.default_rng(11)

    def facets(k, boxes, keep, out, depth, steps, seen):
        """The break k as cells, boxes (x0, x1, z0, z1) cut out of the stone by level and upright planes (Blender x, z),
        each cell taken off behind its own facet: a plane at the cell's outer skin, `depth` plus its step in, turned
        like the skin there (its normals' mean, half way to `out`) and a few degrees more. `keep`: the stone the break
        is on; `seen`: which skin counts as the cell's outside (faces looking out)."""
        for x0, x1, z0, z1 in boxes:
            for z in (z0, z1):
                cut(lambda c, x0=x0, x1=x1: keep(c) and x0 - .02 < c.x < x1 + .02, Vector((0, 0, z)), Vector((0, 0, 1)))
            for x in (x0, x1):
                cut(lambda c, z0=z0, z1=z1: keep(c) and z0 - .02 < c.z < z1 + .02, Vector((x, 0, 0)), Vector((1, 0, 0)))
        cells = []
        for x0, x1, z0, z1 in boxes:
            inside = lambda q, x0=x0, x1=x1, z0=z0, z1=z1: keep(q) and x0 < q.x < x1 and z0 < q.z < z1
            fs = [f for f in bm.faces if inside(f.calc_center_median()) and seen(f.normal)]
            n = sum((f.normal * f.calc_area() for f in fs), Vector()).normalized() * .5 + out * .5
            axis = n.cross(Vector((0, 0, 1))).normalized()
            n = (Quaternion(axis, rng.uniform(-1, 1) * FACET_TILT) @ Quaternion(Vector((0, 0, 1)), rng.uniform(-1, 1) * FACET_TILT) @ n).normalized()
            # the cell's outer skin: the mean of its outermost quarter, at the cell's middle
            h = sorted((v.co.dot(out) for f in fs for v in f.verts), reverse=True)
            top = sum(h[:max(1, len(h) // 4)]) / max(1, len(h) // 4)
            mid = Vector(((x0 + x1) / 2, 0, (z0 + z1) / 2))
            mid += out * (top - mid.dot(out))
            cells.append(dict(box=(x0, x1, z0, z1), co=mid - n * (depth + steps[len(cells)] / .9), no=n))
        for cell in cells:
            x0, x1, z0, z1 = cell['box']
            cut(lambda q, x0=x0, x1=x1, z0=z0, z1=z1: keep(q) and x0 - .01 < q.x < x1 + .01 and z0 - .01 < q.z < z1 + .01, cell['co'], cell['no'])
        planes[k] = dict(kind='cells', xs=sorted({b[i] for b in boxes for i in (0, 1)}), zs=sorted({b[i] for b in boxes for i in (2, 3)}), cells=cells, out=out)
    # the cape (Blender: +y is his back): nine facets over the shoulder blades, the spine and the small of the back
    facets(1, CAPE_CELLS, lambda c: c.y > 0, Vector((0, 1, 0)), CAPE_DEPTH, CAPE_STEPS, lambda n: n.y > .2)
    # the shins (-y is his front): four facets in front of the shin bone, from below the knee to above the ankle
    for k, side in ((4, 'Left'), (5, 'Right')):
        kn, an = head(side + 'Leg'), head(side + 'Foot')
        lo, hi, mid = an.z + .3, kn.z - .2, (kn.z + an.z) / 2 + .05
        boxes = [(kn.x - .75, kn.x, lo, mid + .15), (kn.x, kn.x + .75, lo, mid - .15),
                 (kn.x - .75, kn.x, mid + .15, hi), (kn.x, kn.x + .75, mid - .15, hi)]
        facets(k, boxes, lambda c, kn=kn: c.y < kn.y + .2 and abs(c.x - kn.x) < 1.4, Vector((0, -1, 0)), SHIN_DEPTH, SHIN_STEPS, lambda n: n.y < -.2)
    for k, side, sgn in ((2, 'Left', 1), (3, 'Right', -1)):
        el, wr = head(side + 'ForeArm'), head(side + 'Hand')
        d = (wr - el).normalized()
        across = d.cross(Vector((0, 0, 1))).normalized()
        elbow_n = (Quaternion(across, ARM_CHISEL * sgn) @ d).normalized()
        elbow, wrist = el + d * .12, wr - d * .1
        arm = lambda c, el=el, d=d, sgn=sgn: (c - el).dot(d) > -.4 and (c - el - d * (c - el).dot(d)).length < 1.45 and c.x * sgn > .8
        cut(arm, elbow, elbow_n)
        cut(arm, wrist, d)
        planes[k] = dict(kind='arm', el=el, d=d, elbow=(elbow, elbow_n), wrist=(wrist, d.copy()), sgn=sgn)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(me); me.update(); bm.free()
    return planes


def section(co, adj_edges, plane, keep, band=(-1e9, 1e9)):
    """The outline where the cut `plane` (point, normal) met the body, among the vertices `keep` (a set of indices)
    within the heights `band`: one polygon (vertex indices in order), its chains joined end to nearest end."""
    p0, n = np.array(plane[0][:]), np.array(plane[1][:])
    on = set(int(i) for i in np.nonzero(np.abs((co - p0) @ n) < 2e-4)[0] if i in keep and band[0] - 1e-4 <= co[i, 2] <= band[1] + 1e-4)
    nb = {i: [j for j in adj_edges[i] if j in on] for i in on}
    seen, parts = set(), []
    for start in sorted(on, key=lambda i: len(nb[i])):
        if start in seen:
            continue
        path, prev, u = [], None, start
        while u is not None and u not in seen:
            seen.add(u); path.append(u)
            nxt = [j for j in nb[u] if j != prev and j not in seen]
            prev, u = u, (nxt[0] if nxt else None)
        if len(path) > 1:
            parts.append(path)
    if not parts:
        return []
    parts.sort(key=len, reverse=True)
    poly = parts.pop(0)
    while parts:
        end = co[poly[-1]]
        best = min(range(len(parts)), key=lambda i: min(np.linalg.norm(co[parts[i][0]] - end), np.linalg.norm(co[parts[i][-1]] - end)))
        part = parts.pop(best)
        if np.linalg.norm(co[part[-1]] - end) < np.linalg.norm(co[part[0]] - end):
            part = part[::-1]
        poly += part
    return poly


def fill(co, poly, normal):
    """Triangles (vertex index triples) over the flat polygon `poly`, each facing `normal`."""
    if len(poly) < 3:
        return []
    n = np.array(normal[:]); u = np.cross(n, [0, 0, 1.] if abs(n[2]) < .9 else [1., 0, 0]); u /= np.linalg.norm(u)
    w = np.cross(n, u)
    pts = [Vector((float(co[i] @ u), float(co[i] @ w), 0)) for i in poly]
    out = []
    for a, b, c in tessellate_polygon([pts]):
        t = [poly[a], poly[b], poly[c]]
        if np.cross(co[t[1]] - co[t[0]], co[t[2]] - co[t[0]]) @ n < 0:
            t = [t[0], t[2], t[1]]
        out.append(t)
    return out


def dump(PLATES, OUT):
    os.makedirs(OUT, exist_ok=True)
    rig = bpy.data.objects['guardian_rig']
    body = bpy.data.objects['stone_body']
    rig.animation_data_clear()
    rig.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    assert body.parent == rig
    print('body matrix_parent_inverse identity', body.matrix_parent_inverse == body.matrix_parent_inverse.Identity(4),
          'basis', tuple(body.matrix_basis.translation), 'rig scale', tuple(rig.scale))

    me = body.data
    planes = plane_cuts(me, rig)
    nv = len(me.vertices)
    co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    cav = np.zeros(nv, np.float32)
    me.attributes['cav'].data.foreach_get('value', cav)

    # --- the old plates, at rest in their own rig's armature space
    known = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=decoded(PLATES, OUT))
    new = [o for o in bpy.data.objects if o not in known]
    rig2 = [o for o in new if o.type == 'ARMATURE'][0]
    plates = [o for o in new if o.type == 'MESH'][0]
    rig2.animation_data_clear()
    rig2.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    pa = plates.data.attributes.get('_PIECE') or plates.data.attributes.get('_piece')
    assert pa is not None, 'no _PIECE on the plates'
    pn = len(plates.data.vertices)
    piece_src = np.zeros(pn, np.float32)
    pa.data.foreach_get('value', piece_src)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = plates.evaluated_get(dg)
    to_arm = rig2.matrix_world.inverted() @ plates.matrix_world
    pco = np.array([(to_arm @ v.co)[:] for v in ev.data.vertices])
    # both rigs must stand alike at rest
    err = max((rig.data.bones[b.name].head_local - b.head_local).length for b in rig2.data.bones if b.name in rig.data.bones)
    print('rig rest difference (m)', err)
    kd = KDTree(pn)
    for i, p in enumerate(pco):
        kd.insert(p, i)
    kd.balance()
    piece = np.zeros(nv, np.int32)
    far = np.zeros(nv)
    for i, p in enumerate(co):
        _, j, d = kd.find(p)
        piece[i] = int(round(piece_src[j])); far[i] = d
    print('piece from plates: median gap %.3f, 99%% %.3f m' % (np.median(far), np.percentile(far, 99)))

    # --- weights by name
    names = [g.name for g in body.vertex_groups]
    Wm = np.zeros((nv, len(names)))
    for v in me.vertices:
        for g in v.groups:
            Wm[v.index, g.group] = g.weight
    chest = names.index('mixamorig:Spine2')

    # --- the shoulder: the sharpened weights put the whole turn of the shoulder in a narrow seam under the pauldron,
    # which tore up to a metre wide in the big wind-ups. Round each shoulder joint the Shoulder and Arm weights are
    # smoothed over the mesh (their sum kept), so the turn spreads over a hand's width of stone either side.
    adj = [[] for _ in range(nv)]
    for e in me.edges:
        a, b = e.vertices
        adj[a].append(b); adj[b].append(a)
    for side in ('Left', 'Right'):
        sh, arm = names.index('mixamorig:%sShoulder' % side), names.index('mixamorig:%sArm' % side)
        a0 = np.array(rig.data.bones['mixamorig:%sArm' % side].head_local[:])
        near = np.linalg.norm(co - a0, axis=1)
        region = np.nonzero(near < 1.6)[0]
        fade = np.clip((1.6 - near) / .6, 0, 1)
        both = Wm[:, sh] + Wm[:, arm]
        share = np.where(both > 1e-6, Wm[:, arm] / np.maximum(both, 1e-6), 0)
        for _ in range(14):
            nxt = share.copy()
            for i in region:
                nb = [j for j in adj[i] if both[j] > 1e-3]
                if nb and both[i] > 1e-3:
                    nxt[i] = share[i] * (1 - fade[i] * .8) + np.mean(share[nb]) * fade[i] * .8
            share = nxt
        Wm[region, arm] = both[region] * share[region]; Wm[region, sh] = both[region] * (1 - share[region])
        print(side, 'shoulder smoothed vertices', len(region))

    # --- the cape spring: on the back cape (old plate 4, mantle_back), a share of the chest that is nothing at its top
    # and its edges with the rest of the body (so no seam opens), and grows to the whole chest weight a body length down.
    cape_mask = (piece == 4).astype(float)
    # rings in from the edge of the cape region: 0 on its border, 1 four rings in
    ring = np.where(cape_mask > 0, 99, 0).astype(int)
    frontier = [i for i in range(nv) if cape_mask[i] > 0 and any(cape_mask[j] == 0 for j in adj[i])]
    for i in frontier:
        ring[i] = 0
    step = 0
    while frontier and step < 12:
        step += 1
        nxt = []
        for i in frontier:
            for j in adj[i]:
                if ring[j] == 99:
                    ring[j] = step; nxt.append(j)
        frontier = nxt
    inside = np.clip(ring / 4.0, 0, 1)
    inside = inside * inside * (3 - 2 * inside)
    if cape_mask.sum():
        top = co[cape_mask > 0, 2].max()
        drop = np.clip((top - co[:, 2] - 0.2) / 1.8, 0, 1)
        drop = drop * drop * (3 - 2 * drop)
    else:
        drop = np.zeros(nv)
    cape = cape_mask * inside * drop * Wm[:, chest]
    Wm[:, chest] -= cape
    names.append('mantle_back_spring')
    Wm = np.c_[Wm, cape]
    print('cape vertices', int((cape > 1e-3).sum()), 'max share', float(cape.max()))
    # four bones at most, normalised
    order = np.argsort(-Wm, 1)[:, :4]
    w4 = np.take_along_axis(Wm, order, 1)
    w4 /= np.maximum(w4.sum(1, keepdims=True), 1e-9)

    # --- the three great breaks, built on the body itself (codes per corner: 0 the body; k 1-5 a break's own skin,
    # drawn until it breaks; 8+k what lies under it, drawn after; 16+k only in the falling pieces). k: 1 cape, 2 left
    # forearm, 3 right forearm, 4 left shin, 5 right shin. Each is the skin past its planes (plane_cuts: the skin's edge
    # is the cut, a straight line); under it the flat faces of the cut, fresh stone. The forearm comes off whole, capped
    # at the elbow and at the wrist where its two pieces part.
    me.calc_loop_triangles()
    cn = np.array([c.vector[:] for c in me.corner_normals])
    lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv)
    tri_v = np.array([[lv[l] for l in t.loops] for t in me.loop_triangles])
    tri_l = np.array([list(t.loops) for t in me.loop_triangles])
    nt = len(tri_v)
    cen = co[tri_v].mean(1)
    fn = np.cross(co[tri_v[:, 1]] - co[tri_v[:, 0]], co[tri_v[:, 2]] - co[tri_v[:, 0]])
    fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9)
    head = lambda nm: np.array(rig.data.bones['mixamorig:' + nm].head_local[:])
    # face neighbours over edges
    edge_faces = {}
    for f, (a, b, c) in enumerate(tri_v):
        for u, v in ((a, b), (b, c), (c, a)):
            edge_faces.setdefault((min(u, v), max(u, v)), []).append(f)
    fnb = [[] for _ in range(nt)]
    for fs in edge_faces.values():
        for x in fs:
            fnb[x].extend(y for y in fs if y != x)

    region = np.zeros(nt, np.int32); chunk = np.zeros(nt, np.int32)

    def grown(mask, seed):
        """The triangles of `mask` joined over edges to the triangle `seed`."""
        out = np.zeros(nt, bool)
        if seed < 0 or not mask[seed]:
            return out
        out[seed] = True; todo = [seed]
        while todo:
            f = todo.pop()
            for g in fnb[f]:
                if mask[g] and not out[g]:
                    out[g] = True; todo.append(g)
        return out
    def enclosed(region_m, area, domain, start):
        """The triangles of `area` outside `region_m` that the triangles `start` cannot reach over `domain` (both outside
        `region_m`): a hole in what `region_m` covers, where the skin lies deeper than the cut."""
        free = start & domain & ~region_m
        todo = list(np.nonzero(free)[0])
        while todo:
            f = todo.pop()
            for g in fnb[f]:
                if not free[g] and not region_m[g] and domain[g]:
                    free[g] = True; todo.append(g)
        return area & ~region_m & ~free

    def dips(region_m, near):
        """The triangles `near` (the skin just in front of the cut) outside `region_m` that lie, seen along the cut's
        normal (Blender y), in a slit or hole of what `region_m` covers, closed over 12 cm: the skin's dips deeper than
        the cut (a groove down the spine, a fold's valley), which the flat face covers too."""
        cell = .02
        x0, z0 = cen[region_m, 0].min() - .3, cen[region_m, 2].min() - .3
        nx, nz = int((cen[region_m, 0].max() + .3 - x0) / cell) + 1, int((cen[region_m, 2].max() + .3 - z0) / cell) + 1
        grid = np.zeros((nx, nz), bool)
        b = np.array([(i / 6, j / 6) for i in range(7) for j in range(7 - i)])
        for f in np.nonzero(region_m)[0]:
            a, b_, c = co[tri_v[f]]
            pts = a + np.outer(b[:, 0], b_ - a) + np.outer(b[:, 1], c - a)
            grid[((pts[:, 0] - x0) / cell).astype(int).clip(0, nx - 1), ((pts[:, 2] - z0) / cell).astype(int).clip(0, nz - 1)] = True
        r = 6
        def grow(g, on):
            out = g.copy()
            for dx in range(-r, r + 1):
                for dz in range(-r, r + 1):
                    if dx * dx + dz * dz <= r * r:
                        sh = np.roll(np.roll(g, dx, 0), dz, 1)
                        out = out | sh if on else out & sh
            return out
        closed = grow(grow(grid, True), False)
        ix = ((cen[:, 0] - x0) / cell).astype(int); iz = ((cen[:, 2] - z0) / cell).astype(int)
        inside = (ix >= 0) & (ix < nx) & (iz >= 0) & (iz < nz)
        hit = np.zeros(nt, bool)
        hit[inside] = closed[ix[inside], iz[inside]] & ~grid[ix[inside], iz[inside]]
        return near & ~region_m & hit
    def cell_of(k, pts):
        """Each point's cell of the break k (-1 outside all)."""
        out = np.full(len(pts), -1)
        for i, c in enumerate(planes[k]['cells']):
            x0, x1, z0, z1 = c['box']
            out[(pts[:, 0] > x0) & (pts[:, 0] < x1) & (pts[:, 2] > z0) & (pts[:, 2] < z1)] = i
        return out
    cells_of = {}

    def take(k, keep):
        """The break k's skin: in its cells, in front of their facets, on the stone `keep` takes; and the dips."""
        pl = planes[k]; cell = cell_of(k, cen); cells_of[k] = cell
        P0 = np.array([c['co'][:] for c in pl['cells']]); N0 = np.array([c['no'][:] for c in pl['cells']])
        front = np.where(cell >= 0, np.einsum('ij,ij->i', cen - P0[cell.clip(0)], N0[cell.clip(0)]), -1e9)
        # (and the outer skin a little behind the facet: a fold's valley, a groove down the spine, so the faces have no
        # holes where it lies deeper; it is laid forward onto the facet)
        looks = fn @ np.array(pl['out'][:])
        m = (cell >= 0) & keep & (region == 0) & ((front > 0) | (front > -.5) & (looks > .15))
        m |= dips(m, (cell >= 0) & keep & (front > -.6) & (region == 0))
        return m
    # the cape (Blender: +y is his back); its three slabs (the view's) by the old split: the middle, and either shoulder
    # (not the arms' own stone where it hangs in front of the outer cells: it stays with the arm)
    limb = [j for j, nm in enumerate(names) if any(b in nm for b in ('LeftArm', 'RightArm', 'ForeArm', 'Hand'))]
    armed = Wm[:, limb].sum(1)[tri_v].mean(1)
    m = take(1, (cen[:, 1] > 0) & (armed < .5))
    region[m] = 1
    chunk[m] = np.where(cen[m, 0] > .95, 1, np.where(cen[m, 0] < -.95, 2, 0))
    # forearms: past the elbow's cut plane, near the forearm's line; the fist past the wrist's
    for k in (2, 3):
        pl = planes[k]; sgn = pl['sgn']
        el, d = np.array(pl['el'][:]), np.array(pl['d'][:])
        e0, en = (np.array(v[:]) for v in pl['elbow']); w0, wn = (np.array(v[:]) for v in pl['wrist'])
        along = (cen - el) @ d
        off = np.linalg.norm((cen - el) - np.outer(along, d), axis=1)
        mask = ((cen - e0) @ en > 0) & (off < 1.45) & (cen[:, 0] * sgn > .8) & (region == 0)
        seed = int(np.argmin(np.where(mask, np.abs(along - (w0 - el) @ d), 1e9)))
        m = grown(mask, seed)
        region[m] = k
        chunk[m] = ((cen[m] - w0) @ wn > 0).astype(np.int32)
    # shins: in front of their four facets, on the front of the shin bone; its two plates the upper and lower row
    for k, side in ((4, 'Left'), (5, 'Right')):
        kn = head(side + 'Leg')
        m = take(k, (cen[:, 1] < kn[1] + .2) & (np.abs(cen[:, 0] - kn[0]) < 1.4))
        region[m] = k; chunk[m] = (cells_of[k][m] < 2).astype(np.int32)
    for k in range(1, 6):
        print('break', k, 'faces', int((region == k).sum()), 'chunks', np.bincount(chunk[region == k]).tolist())

    # A point laid onto a facet is skinned by its own vertex's weights on the facet's carrying bones only (the trunk for
    # the cape, the shin bone for a shin): the thigh's or an arm's share would bend the flat faces into shards as he
    # moves. Each such source is one more after the body's vertices; the same vertex gives the same source on every
    # facet, so the steps between facets stay closed.
    extra, extra_w = {}, []
    CARRY = {1: {'Hips', 'Spine', 'Spine1', 'Spine2', 'mantle_back_spring'}, 4: {'LeftLeg'}, 5: {'RightLeg'}}

    def carried(i, k):
        if (i, k) not in extra:
            cols = [j for j, nm in enumerate(names) if nm.replace('mixamorig:', '') in CARRY[k]]
            w = np.zeros(Wm.shape[1]); w[cols] = Wm[i, cols]
            if w.sum() < 1e-6:
                w[cols[0]] = 1
            extra[(i, k)] = nv + len(extra_w); extra_w.append(w / w.sum())
        return extra[(i, k)]
    # corners: (position, normal, source vertex, code, chunk, glow)
    P, N, S, C, K, G = [], [], [], [], [], []

    def tri(ps, ns, srcs, code, ch, glow):
        for p, n_, s_ in zip(ps, ns, srcs):
            P.append(p); N.append(n_); S.append(s_); C.append(code); K.append(ch); G.append(glow)

    for f in range(nt):
        tri([co[v] for v in tri_v[f]], [cn[l] for l in tri_l[f]], tri_v[f], region[f], chunk[f], 0.)
    level = lambda z: (Vector((0, 0, z)), Vector((0, 0, 1)))
    upright = lambda x: (Vector((x, 0, 0)), Vector((1, 0, 0)))
    for k in range(1, 6):
        fs = np.nonzero(region == k)[0]
        if not len(fs):
            continue
        # the flat faces of the cut: what lies under (8+k, drawn after the break) and, for the forearm that falls as it
        # is, the pieces' own (16+k; the view makes the cape's and the shins' slabs itself). Each: the plane, its
        # heights, then (which way it faces: 1 the plane's normal, code, chunk)...
        pl = planes[k]
        if pl['kind'] == 'arm':
            verts = set(int(v) for v in tri_v[fs].ravel())
            for plane, faces_ in ((pl['elbow'], ((-1, 16 + k, 0),)), (pl['wrist'], ((1, 16 + k, 0), (-1, 16 + k, 1)))):
                poly = section(co, adj, plane, verts)
                print('break', k, 'cut face', len(poly), 'points')
                for out, code, ch in faces_:
                    n_ = np.array(plane[1][:]) * out
                    for t in fill(co, poly, n_):
                        q = [co[i] for i in t]; tri(q, [n_] * 3, t, code, ch, 1.)
            # the stump's face: ARM_FACETS chiselled facets meeting at a point a little proud of the cut, each through
            # two corners of the outline; the outline between them dropped onto its facet, a broken rim with its depth
            poly = section(co, adj, pl['elbow'], verts)
            n_ = np.array(pl['elbow'][1][:])
            mid = co[poly].mean(0)
            tip, tip_src = mid + n_ * ARM_LIFT, poly[int(np.argmin(np.linalg.norm(co[poly] - mid, axis=1)))]
            corners = [round(j * len(poly) / ARM_FACETS) for j in range(ARM_FACETS)] + [len(poly)]
            for j in range(ARM_FACETS):
                arc = [poly[i % len(poly)] for i in range(corners[j], corners[j + 1] + 1)]
                a2, b2 = co[arc[0]], co[arc[-1]]
                m_ = np.cross(a2 - tip, b2 - tip); m_ /= max(np.linalg.norm(m_), 1e-9)
                if m_ @ n_ < 0:
                    m_ = -m_
                drop = [co[i] + n_ * ((tip - co[i]) @ m_ / (n_ @ m_)) for i in arc]
                for i in range(len(arc) - 1):
                    q, sr = [tip, drop[i], drop[i + 1]], [tip_src, arc[i], arc[i + 1]]
                    if np.cross(q[1] - q[0], q[2] - q[0]) @ m_ < 0:
                        q, sr = [q[0], q[2], q[1]], [sr[0], sr[2], sr[1]]
                    tri(q, [m_] * 3, sr, 8 + k, 0, 1.)
                    # the rim: from the outline on the skin to the facet, facing out from the stump's middle
                    p, r = co[arc[i]], co[arc[i + 1]]
                    out = np.cross(r - p, n_); out /= max(np.linalg.norm(out), 1e-9)
                    if out @ ((p + r) / 2 - mid) < 0:
                        out = -out
                    for q, sr in (([p, r, drop[i + 1]], (arc[i], arc[i + 1], arc[i + 1])), ([p, drop[i + 1], drop[i]], (arc[i], arc[i + 1], arc[i]))):
                        if np.linalg.norm(np.cross(q[1] - q[0], q[2] - q[0])) < 1e-9:
                            continue
                        if np.cross(q[1] - q[0], q[2] - q[0]) @ out < 0:
                            q, sr = [q[0], q[2], q[1]], (sr[0], sr[2], sr[1])
                        tri(q, [out] * 3, sr, 8 + k, 0, 1.)
            continue
        # the cape and the shins: the skin they take off, laid flat onto its cell's facet (each point moved along the
        # facet's normal, kept in the level and upright cuts it lies on), so the faces under it cover just what it
        # covered; between two facets a step in their cut's plane, and between the skin's edge on a cut and a facet a
        # ledge: one broken edge with its thickness
        cells, cell = pl['cells'], cells_of[k]
        bounds = [(np.array([0, 0, z]), np.array([0, 0, 1.])) for z in pl['zs']] + [(np.array([x, 0, 0]), np.array([1., 0, 0])) for x in pl['xs']]
        on = lambda i: [j for j, (b0, bn) in enumerate(bounds) if abs((co[i] - b0) @ bn) < 2e-4]

        def laid(i, c):
            p_, n_ = np.array(cells[c]['co'][:]), np.array(cells[c]['no'][:])
            dist = (co[i] - p_) @ n_
            if abs(dist) < 2e-4:
                return co[i]
            d = n_.copy()
            for j in on(i):
                bn = bounds[j][1]; d = d - (d @ bn) * bn
            return co[i] if abs(d @ n_) < 1e-3 else co[i] - d * (dist / (d @ n_))

        def quad(a2, b2, c2, d2, src, out):
            """Two triangles a2 b2 c2, a2 c2 d2 (sources src) facing `out`, unless they have no area."""
            if np.linalg.norm(c2 - b2) + np.linalg.norm(d2 - a2) < 1e-4:
                return
            for q, sr in (([a2, b2, c2], (src[0], src[1], src[2])), ([a2, c2, d2], (src[0], src[2], src[3]))):
                if np.linalg.norm(np.cross(q[1] - q[0], q[2] - q[0])) < 1e-9:
                    continue
                if np.cross(q[1] - q[0], q[2] - q[0]) @ out < 0:
                    q, sr = [q[0], q[2], q[1]], (sr[0], sr[2], sr[1])
                tri(q, [out] * 3, sr, 8 + k, 0, 1.)
        mine = set(int(f) for f in fs)
        outward = np.array(pl['out'][:])
        flat_tris = {}
        for f in fs:
            c = cell[f]
            n_ = np.array(cells[c]['no'][:])
            q = [laid(i, c) for i in tri_v[f]]
            src = [int(i) if np.linalg.norm(q[j] - co[i]) < 1e-6 else carried(int(i), k) for j, i in enumerate(tri_v[f])]
            # (skin that faced away, an overhang's underside, lands turned over: turned back, it covers its share)
            if np.cross(q[1] - q[0], q[2] - q[0]) @ n_ < 0:
                q, src = [q[0], q[2], q[1]], [src[0], src[2], src[1]]
            flat_tris.setdefault(c, []).append((q, src))
            for u, v in ((tri_v[f][0], tri_v[f][1]), (tri_v[f][1], tri_v[f][2]), (tri_v[f][2], tri_v[f][0])):
                shared = [j for j in on(u) if j in on(v)]
                if not shared:
                    continue
                bn = bounds[shared[0]][1]
                others = [g for g in edge_faces[(min(u, v), max(u, v))] if g != f]
                g = others[0] if others else -1
                u2, v2 = laid(u, c), laid(v, c)
                if g in mine:
                    # a step between two facets, made once (from the facet that lies further out), facing the other
                    if cell[g] == c or g < f and False:
                        continue
                    u3, v3 = laid(u, cell[g]), laid(v, cell[g])
                    if ((u2 + v2) - (u3 + v3)) @ outward <= 0:
                        continue
                    out = bn if (cen[g] - (co[u] + co[v]) / 2) @ bn > 0 else -bn
                    quad(u2, v2, v3, u3, tuple(carried(int(x), k) for x in (u, v, v, u)), out)
                else:
                    # a ledge from the skin's edge to the facet, facing the stone that went (where the skin's triangle was)
                    out = bn if (cen[f] - (co[u] + co[v]) / 2) @ bn > 0 else -bn
                    quad(co[u], co[v], v2, u2, (u, v, carried(int(v), k), carried(int(u), k)), out)
        # each facet one flat face: its laid triangles merged (bmesh: weld, dissolve the coplanar inner edges, fill the
        # outline again), so it carries no inner points to streak, and few triangles
        for c, items in flat_tris.items():
            n_ = np.array(cells[c]['no'][:])
            fb = bmesh.new(); vmap = {}; lay = fb.verts.layers.int.new('src')
            for q, src in items:
                vs = []
                for p_, s_ in zip(q, src):
                    key_ = (int(s_), tuple(np.round(p_ * 2000).astype(int)))
                    if key_ not in vmap:
                        vmap[key_] = fb.verts.new(p_.tolist()); vmap[key_][lay] = int(s_)
                    vs.append(vmap[key_])
                if len(set(vs)) == 3:
                    try:
                        fb.faces.new(vs)
                    except ValueError:
                        pass
            bmesh.ops.remove_doubles(fb, verts=list(fb.verts), dist=1e-4)
            bmesh.ops.dissolve_limit(fb, angle_limit=math.radians(1), verts=list(fb.verts), edges=list(fb.edges))
            bmesh.ops.triangulate(fb, faces=list(fb.faces), quad_method='BEAUTY', ngon_method='BEAUTY')
            for face in fb.faces:
                q = [np.array(v.co[:]) for v in face.verts]; src = [v[lay] for v in face.verts]
                if np.cross(q[1] - q[0], q[2] - q[0]) @ n_ < 0:
                    q, src = [q[0], q[2], q[1]], [src[0], src[2], src[1]]
                tri(q, [n_] * 3, src, 8 + k, 0, 1.)
            fb.free()
    P = np.array(P); N = np.array(N); S = np.array(S); C = np.array(C); K = np.array(K); G = np.array(G, np.float32)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    key = {}; src_corner = []; idx = np.empty(len(P), np.int64)
    for i in range(len(P)):
        kk = (tuple(np.round(P[i] * 2000).astype(int)), tuple(np.round(N[i] * 1000).astype(int)), int(C[i]), int(K[i]), int(S[i]))
        if kk not in key:
            key[kk] = len(src_corner); src_corner.append(i)
        idx[i] = key[kk]
    sc = np.array(src_corner)
    tris = idx.reshape(-1, 3).astype(np.uint32)
    src = S[sc]
    if extra_w:
        Wx = np.r_[Wm, np.array(extra_w)]
        order = np.argsort(-Wx, 1)[:, :4]
        w4 = np.take_along_axis(Wx, order, 1); w4 /= np.maximum(w4.sum(1, keepdims=True), 1e-9)
        back = np.array([i for (i, _), _x in sorted(extra.items(), key=lambda e: e[1])])
        cav, piece = np.r_[cav, cav[back]], np.r_[piece, piece[back]]
    print('vertices', nv, '-> with the breaks', len(sc), 'tris', len(tris), 'drawn at first', int((C[::3] < 8).sum()))
    # raw little-endian arrays and their shapes, for guardian_body.mjs
    arrays = dict(position=P[sc].astype(np.float32), normal=N[sc].astype(np.float32), tris=tris,
                  joints=order[src].astype(np.int32), weights=w4[src].astype(np.float32),
                  # a cut's faces are fresh stone: none of the sculpt's creases and cracks of the skin they were laid from
                  cav=np.where(C[sc] >= 8, 0., cav[src]).astype(np.float32),
                  piece=piece[src].astype(np.int32), code=C[sc].astype(np.int32), chunk=K[sc].astype(np.int32), glow=G[sc])
    meta = {}
    for k, a in arrays.items():
        a = np.ascontiguousarray(a).astype({'f': '<f4', 'i': '<i4', 'u': '<u4'}[a.dtype.kind])
        a.tofile(os.path.join(OUT, k + '.bin')); meta[k] = list(a.shape)
    meta['names'] = [str(x) for x in names]
    json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'))
    print('wrote', OUT)


# ---------------------------------------------------------------------------------------------------------------- death
def death(SIDE, OUT):
    """The guardian's death as a clip on the game's rig, DeathL (he topples to his left) or DeathR, baked from the
    accepted film's death: down on one knee; the blow at the brow; stillness; the good knee gives way (both knees,
    trunk upright, the hand of the falling side to the ground); the hand slips; the whole length of him tips sideways,
    slow then fast, about the knee; shoulder, chest, head strike the stone a tenth of a second apart; in the head's
    impact dust he settles flat on his back, chest up, arms along his sides, the face turned to the side of the eye.
    The topple is carried in the Hips bone, so the game's mixer plays it on the rig as is. DeathR is built from the
    other side's clips: a mirror of the bone turns does not suit this rig's bone frames."""
    os.makedirs(OUT, exist_ok=True)
    sc = bpy.context.scene
    sc.render.fps = 30
    rig = bpy.data.objects['guardian_rig']
    body = bpy.data.objects['stone_body']
    H = 'mixamorig:Hips'
    print('actions', sorted(a.name for a in bpy.data.actions))
    rig.rotation_mode = 'QUATERNION'
    BASE = rig.matrix_world.copy()

    def sample(action, f):
        set_action(rig, action)
        sc.frame_set(int(math.floor(f)), subframe=f - math.floor(f))
        return {pb.name: (pb.location.copy(), pb.rotation_quaternion.copy(), pb.scale.copy()) for pb in rig.pose.bones}

    def apply_pose(pose):
        rig.animation_data.action = None
        for pb in rig.pose.bones:
            l, r, s = pose[pb.name]
            pb.location, pb.rotation_quaternion, pb.scale = l, r, s

    def blend(p, q, w):
        out = {}
        for k in p:
            l0, r0, s0 = p[k]
            l1, r1, s1 = q[k]
            if r0.dot(r1) < 0:
                r1 = -r1
            out[k] = (l0.lerp(l1, w), r0.slerp(r1, w), s0.lerp(s1, w))
        return out

    def smooth(x):
        x = max(0.0, min(1.0, x))
        return x * x * (3 - 2 * x)

    def rotq(bone, axis, deg):
        R = rig.data.bones[bone].matrix_local.to_quaternion()
        return R.inverted() @ Quaternion(axis, math.radians(deg)) @ R

    def add_rot(pose, bone, axis, deg):
        l, r, s = pose[bone]
        pose[bone] = (l, r @ rotq(bone, axis, deg), s)

    hips_rest = rig.data.bones[H].matrix_local.copy()

    # ------------------------------------------------------------ the poses (Blender: +X his left, -Y his front, Z up)
    # L: he topples to his left (down on the right knee first, the left knee gives way); R: the same on the other side.
    S = 1 if SIDE == 'L' else -1
    FALL, KNEEL = ('Left', 'Right') if SIDE == 'L' else ('Right', 'Left')
    down = sample('KneeCrash' + KNEEL[0], 56)     # down on one knee, the trunk upright
    down_L = sample('KneeCrash' + FALL[0], 56)
    idle = sample('IdleBreath', 0)
    LEFT_LEG = ['mixamorig:%s%s' % (FALL, b_) for b_ in ('UpLeg', 'Leg', 'Foot', 'ToeBase')]
    names = [g.name for g in body.vertex_groups]

    def dom(vset):
        return [v.index for v in body.data.vertices if v.groups and names[max(v.groups, key=lambda g: g.weight).group] in vset]

    LLEG = dom({'mixamorig:%s%s' % (FALL, b_) for b_ in ('Leg', 'Foot', 'ToeBase', 'UpLeg')})
    RLEG = dom({'mixamorig:%s%s' % (KNEEL, b_) for b_ in ('Leg', 'Foot', 'ToeBase')})
    TORSO = dom({'mixamorig:' + b for b in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder')})
    for m in body.modifiers:
        m.show_viewport = True

    def verts_world(pose, T, idx):
        apply_pose(pose)
        rig.matrix_world = T
        bpy.context.view_layer.update()
        ev = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mw = body.matrix_world
        vs = ev.data.vertices
        out = np.array([(mw @ vs[i].co)[:] for i in idx])
        rig.matrix_world = BASE
        return out

    def make_kneel2(w, drop):
        k = dict(down)
        for b in LEFT_LEG:
            l0, r0, s0 = down[b]
            l1, r1, s1 = down_L[b]
            if r0.dot(r1) < 0:
                r1 = -r1
            k[b] = (l0.lerp(l1, w), r0.slerp(r1, w), s0)
        l_, r_, s_ = down[H]
        k[H] = (l_ + hips_rest.to_3x3().inverted() @ Vector((0, 0, drop)), r_, s_)
        return k

    lift = max(0.0, -verts_world(down, BASE, RLEG)[:, 2].min() - 0.04)
    LIFT = Matrix.Translation((0, 0, lift))
    print('knee lift', lift)
    best = None
    for drop in (0.0, -0.12, -0.25, -0.38, -0.5):
        for w in (0.0, 0.2, 0.35, 0.5, 0.65, 0.8, 1.0):
            k2 = make_kneel2(w, drop)
            lz = verts_world(k2, LIFT @ BASE, LLEG)[:, 2].min()
            rz = verts_world(k2, LIFT @ BASE, RLEG)[:, 2].min()
            score = abs(lz + 0.03) + max(0, -0.12 - rz) * 3 + max(0, rz - 0.05) * 3 - w * 0.05
            if best is None or score < best[0]:
                best = (score, w, drop, lz, rz)
    print('kneel2', best)
    kneel2 = make_kneel2(best[1], best[2])

    # ------------------------------------------------------------ marks (clip frames, 30 fps; the game's finish tick = 2 * frame)
    M = dict(strike=30, still=40, knee=98, hand=108, slip=118, fall=122, impact=167, chest=170, head=173, settle=190, end=333)
    n_fall = M['impact'] - M['fall']
    # the pivot: under the left knee in kneel2 (world, base placement)
    apply_pose(kneel2)
    rig.matrix_world = LIFT @ BASE
    bpy.context.view_layer.update()
    knee_l = rig.matrix_world @ rig.pose.bones['mixamorig:%sLeg' % FALL].head
    rig.matrix_world = BASE
    fall_dir = Vector((S * 1.0, 0.08, 0)).normalized()      # to his side, a little back
    axis = Vector((0, 0, 1)).cross(fall_dir).normalized()
    pivot = Vector((knee_l.x + S * 0.4, knee_l.y, 0.0))
    Lc = 4.0
    print('pivot', tuple(pivot), 'knee', tuple(knee_l))

    def rot_T(th, roll=0.0):
        R = Matrix.Translation(pivot) @ Matrix.Rotation(th, 4, axis) @ Matrix.Translation(-pivot)
        return Matrix.Translation((0, 0, roll)) @ R @ LIFT @ BASE

    # the arm of the falling side reaches to the stone: an IK constraint on the forearm, its target an empty
    tgt = bpy.data.objects.new('hand_target', None)
    sc.collection.objects.link(tgt)
    pb_fore = rig.pose.bones['mixamorig:%sForeArm' % FALL]
    ik = pb_fore.constraints.new('IK')
    ik.target = tgt
    ik.chain_count = 2
    ik.influence = 0.0

    def death_pose(f):
        """(pose) before the IK: kneel, the blow's jolt, stillness, the second knee, the lean and fall."""
        pose = dict(down)
        # presenting the brow a little forward before the blow; the jolt of the blow back through the head and chest
        lean = 6 * (1 - smooth((f - M['strike']) / 4.0))
        jolt = 9 * smooth((f - M['strike']) / 3.0) * (1 - smooth((f - M['strike'] - 4) / 22.0))
        add_rot(pose, 'mixamorig:Spine2', Vector((1, 0, 0)), lean - jolt * .5)
        add_rot(pose, 'mixamorig:Head', Vector((1, 0, 0)), -jolt)
        w2 = smooth((f - M['knee']) / (M['fall'] - M['knee']))
        if w2 > 0:
            pose = blend(pose, kneel2, w2)
        # after the eyes go out the head sinks a little
        sink = smooth((f - M['knee'] + 6) / 16.0)
        add_rot(pose, 'mixamorig:Neck', Vector((1, 0, 0)), 10 * sink)
        add_rot(pose, 'mixamorig:Head', Vector((1, 0, 0)), 12 * sink)
        if f >= M['fall']:
            u = smooth((f - M['fall']) / n_fall)
            add_rot(pose, 'mixamorig:Head', Vector((1, 0, 0)), -16 * u)
        if f >= M['impact']:
            # the chest rolls onto the back, the head comes down last and turns to his front (toward the eye)
            r = smooth((f - M['impact']) / (M['chest'] - M['impact'] + 2))
            add_rot(pose, 'mixamorig:Spine2', Vector((0, 1, 0)), -10 * S * r)
            hd = smooth((f - M['chest']) / (M['head'] - M['chest'] + 1))
            # the face turns to his back's side, where the eye of the end stands (the Keeper comes to it from his front)
            add_rot(pose, 'mixamorig:Neck', Vector((0, 1, 0)), -14 * S * hd)
            add_rot(pose, 'mixamorig:Neck', Vector((0, 0, 1)), -S * HEAD_TURN * .35 * hd)
            add_rot(pose, 'mixamorig:Head', Vector((0, 0, 1)), -S * HEAD_TURN * .65 * hd)
            # lying, the chin comes up off his chest: the face is seen, turned to the side
            add_rot(pose, 'mixamorig:Neck', Vector((1, 0, 0)), -12 * hd)
            add_rot(pose, 'mixamorig:Head', Vector((1, 0, 0)), -22 * hd)
        return pose

    # the fall: an inverted pendulum about the knee, slow then fast, to the angle where he lies
    HEAD_TURN = 78.0

    def fall_curve(th0):
        th, om, out = th0, 0.0, []
        dt = 1 / 30 / 8
        for i in range(n_fall * 8 + 400):
            if i % 8 == 0:
                out.append(th)
            om += 9.81 / Lc * math.sin(th) * dt
            th += om * dt
            if th >= th_end:
                out.append(th_end)
                return out
        return out

    ARMS = ['mixamorig:%s%s' % (s_, b_) for s_ in ('Left', 'Right') for b_ in ('Arm', 'ForeArm', 'Hand')]
    LEGS_ALL = ['mixamorig:%s%s' % (s_, b_) for s_ in ('Left', 'Right') for b_ in ('UpLeg', 'Leg', 'Foot', 'ToeBase')]

    def open_out(pose, w_legs, w_arms):
        """As he goes over the arms go slack toward his sides (no fist left in the air); lying, the folded legs open out."""
        pose = dict(pose)
        for names_, share in ((LEGS_ALL, w_legs), (ARMS, w_arms)):
            for b_ in names_:
                l0, r0, s0 = pose[b_]
                l1, r1, s1 = idle[b_]
                if r0.dot(r1) < 0:
                    r1 = -r1
                pose[b_] = (l0, r0.slerp(r1, share), s0)
        return pose

    # The fall ends where he meets the stone (no lift): the angle found on the pose he strikes in (his body and arms;
    # the folded legs lie on the stone already).
    ALL = list(range(0, len(body.data.vertices), 5))
    _legs = set(dom({'mixamorig:%s%s' % (s_, b_) for s_ in ('Left', 'Right') for b_ in ('UpLeg', 'Leg', 'Foot', 'ToeBase', 'Toe_End')}))
    LYING = sorted(set(TORSO) | _legs)

    def lowest_torso(th):
        # the first of him to meet the stone, whatever it is (an elbow, a knee, the shoulder)
        return verts_world(open_out(death_pose(M['impact']), 0, .85), rot_T(th), TORSO)[:, 2].min()

    lo_, hi_ = math.radians(30), math.radians(95)
    for _ in range(16):
        mid = (lo_ + hi_) / 2
        if lowest_torso(mid) > -0.04:
            lo_ = mid
        else:
            hi_ = mid
    th_end = lo_
    print('he meets the stone at deg', round(math.degrees(th_end), 1))

    lo, hi = 1e-4, 0.5
    for _ in range(50):
        mid = (lo + hi) / 2
        if len(fall_curve(mid)) - 1 > n_fall:
            lo = mid
        else:
            hi = mid
    curve = (fall_curve(hi) + [th_end] * (n_fall + 1))[:n_fall + 1]
    th_lean = curve[0]
    print('fall from deg', math.degrees(th_lean))

    frames = {}
    roll = 0.0
    hand_at = None
    PHI = S * math.radians(-80)

    def head_hips(pose, T):
        apply_pose(pose)
        rig.matrix_world = T
        bpy.context.view_layer.update()
        hp = T @ rig.pose.bones[H].head
        hd = T @ rig.pose.bones['mixamorig:Head'].head
        rig.matrix_world = BASE
        return hp, hd

    for f in range(0, M['end'] + 1):
        pose = death_pose(f)
        if f >= M['fall']:
            # the whole length of him: the folded legs open part way as he goes over
            go, lie = smooth((f - M['fall']) / (n_fall * .8)), smooth((f - M['impact']) / 16.0)
            # lying, both arms come down along his sides (no fist up in the air, no arm out across the floor)
            pose = open_out(pose, .7 * lie, .85 * go + .15 * lie)
        th = 0.0
        if f >= M['knee']:
            th = th_lean * smooth((f - M['knee']) / (M['fall'] - M['knee']))
        if f >= M['fall']:
            th = curve[min(f - M['fall'], n_fall)]
        T = rot_T(th)
        if f >= M['impact']:
            # shoulder first; then he rolls onto his back about his own length: the chest comes down, the head last
            u = (f - M['impact']) / (M['head'] - M['impact'])
            phi = PHI * (min(1.0, u) ** 1.6 if u < 1 else 1.0)
            hp, hd = head_hips(pose, T)
            ax = Vector((hd.x - hp.x, hd.y - hp.y, 0)).normalized()
            T = Matrix.Translation(hp) @ Matrix.Rotation(phi, 4, ax) @ Matrix.Translation(-hp) @ T
        # the hand of the falling side to the stone: reaches from 'knee' to 'hand', holds, slips out from 'slip'
        # (the hand slips out along the stone and the arm stays stretched on it as he goes over, until he lies)
        w_hand = smooth((f - M['knee'] - 2) / (M['hand'] - M['knee'] - 2)) * (1 - smooth((f - M['impact']) / 12.0))
        if w_hand > 0:
            if hand_at is None:
                apply_pose(kneel2)
                rig.matrix_world = rot_T(th_lean)
                bpy.context.view_layer.update()
                sh = rig.matrix_world @ rig.pose.bones['mixamorig:%sArm' % FALL].head
                hand_at = Vector((sh.x + S * 1.7, sh.y - 0.6, 0.35))
                rig.matrix_world = BASE
            slip = smooth((f - M['slip']) / 6.0)
            reach = smooth((f - M['fall']) / n_fall)
            tgt.location = hand_at + Vector((S * (0.9 * slip + 2.6 * reach), -0.2 * slip, -0.2 * reach))
        if M['fall'] <= f < M['impact']:
            # going over: nothing of his body through the stone
            low = verts_world(pose, T, TORSO)[:, 2].min()
            roll = max(0.0, -low + 0.0)
        elif f >= M['impact']:
            # lying: resting on the stone, a few centimetres into it, never above it (on his body and legs: an arm
            # under him goes a little into the stone rather than hold him up in the air)
            low = verts_world(pose, T, LYING)[:, 2].min()
            roll = -low - 0.03
        if f == M['impact']:
            for nm_, idx_ in (('torso', TORSO), ('legs', LLEG + RLEG), ('all', ALL)):
                print('lowest at impact', nm_, round(float(verts_world(pose, T, idx_)[:, 2].min()), 2))
        frames[f] = (pose, Matrix.Translation((0, 0, roll)) @ T, w_hand)
        if f in (M['fall'], M['impact'] - 1, M['impact'], M['head'], M['end']):
            print('frame', f, 'th', round(math.degrees(th), 1), 'lift', round(roll, 2))
    print('lift at the end', roll)

    # ------------------------------------------------------------ the settle under the dust
    # From the head's impact he settles in the dust, in SETTLE frames, to the accepted film's pose: flat on his back,
    # chest up, both arms along his sides, legs almost straight, the face up and turned a little to his front.
    SETTLE = 8
    # (to his back's side, where the end's eye stands past the crown; the R clip is built from the other side's clips:
    # its own numbers give the mirror of L's face)
    FACE_TURN = -30.0 if SIDE == 'L' else -16.0
    lie_pose = dict(idle)
    for b_ in list(lie_pose):
        if 'mantle' in b_.lower():
            lie_pose[b_] = frames[M['head']][0][b_]
    # the arms a little out from the flanks (they lie beside him, not under him)
    ARM_IN, LEG_IN = 24.0, 6.0
    add_rot(lie_pose, 'mixamorig:LeftArm', Vector((0, 1, 0)), ARM_IN)
    add_rot(lie_pose, 'mixamorig:RightArm', Vector((0, 1, 0)), -ARM_IN)
    add_rot(lie_pose, 'mixamorig:LeftUpLeg', Vector((0, 1, 0)), LEG_IN)
    add_rot(lie_pose, 'mixamorig:RightUpLeg', Vector((0, 1, 0)), -LEG_IN)
    add_rot(lie_pose, 'mixamorig:Neck', Vector((0, 0, 1)), S * FACE_TURN * .4)
    add_rot(lie_pose, 'mixamorig:Head', Vector((0, 0, 1)), S * FACE_TURN * .6)
    # the chin up, the head tipped back a little: the face looks up and toward the crown, where the Keeper will stand
    CHIN = 22.0 if SIDE == 'L' else 12.0
    add_rot(lie_pose, 'mixamorig:Neck', Vector((1, 0, 0)), -CHIN * .35)
    add_rot(lie_pose, 'mixamorig:Head', Vector((1, 0, 0)), -CHIN * .65)

    def hips_local(pose):
        apply_pose(pose)
        bpy.context.view_layer.update()
        return rig.pose.bones[H].head.copy()

    pose_a, T_a, _w = frames[M['head']]
    hpa, hda = head_hips(pose_a, T_a)
    # flat on his back: his front (-Y) up, his crown along the topple's own line from hips to head
    R0 = Matrix.Rotation(math.radians(-90), 4, 'X')
    hp0, hd0 = head_hips(lie_pose, R0 @ BASE)
    want = math.atan2(hda.y - hpa.y, hda.x - hpa.x)
    have = math.atan2(hd0.y - hp0.y, hd0.x - hp0.x)
    Rz = Matrix.Rotation(want - have, 4, 'Z')
    T_b = Rz @ R0 @ BASE
    hp1, hd1 = head_hips(lie_pose, T_b)
    # the same middle on the ground as where he fell (between hips and head)
    mid_a, mid_b = (hpa + hda) / 2, (hp1 + hd1) / 2
    T_b = Matrix.Translation((mid_a.x - mid_b.x, mid_a.y - mid_b.y, 0)) @ T_b
    low = verts_world(lie_pose, T_b, LYING)[:, 2].min()
    T_b = Matrix.Translation((0, 0, -low - 0.03)) @ T_b
    hl_a, hl_b = hips_local(pose_a), hips_local(lie_pose)
    la, qa, sa = T_a.decompose()
    lb, qb, sb = T_b.decompose()
    if qa.dot(qb) < 0:
        qb = -qb
    for f in range(M['head'] + 1, M['end'] + 1):
        w = smooth((f - M['head']) / SETTLE)
        pose = blend(pose_a, lie_pose, w)
        q = qa.slerp(qb, w)
        Mr = Matrix.LocRotScale(None, q, sa.lerp(sb, w))
        h = (T_a @ hl_a).lerp(T_b @ hl_b, w)
        hl = hl_a.lerp(hl_b, w)
        T = Matrix.Translation(h - Mr @ hl) @ Mr
        # resting on the stone as it settles: never into it more than a few centimetres
        if w < 1:
            low = verts_world(pose, T, LYING)[:, 2].min()
            T = Matrix.Translation((0, 0, max(0.0, -low - 0.03))) @ T
        frames[f] = (pose, T, frames[f][2] * (1 - w))
    print('settled: hips', tuple(round(v, 2) for v in head_hips(lie_pose, T_b)[0]), 'head', tuple(round(v, 2) for v in head_hips(lie_pose, T_b)[1]))

    # ------------------------------------------------------------ bake: the rig object stays at BASE; the topple goes into the Hips
    for a in list(bpy.data.actions):
        a.use_fake_user = False
    for m in body.modifiers:
        m.show_viewport = False
    # Pose each frame with no action on the rig (an assigned action would be evaluated over the pose), read the
    # result, then write every key at once.
    vals = []
    for f in range(0, M['end'] + 1):
        pose, T, w_hand = frames[f]
        apply_pose(pose)
        ik.influence = w_hand
        rig.matrix_world = BASE
        bpy.context.view_layer.update()
        A = BASE.inverted() @ T                     # the body's extra turn and lift, in the armature's space
        mats = {pb.name: pb.matrix.copy() for pb in rig.pose.bones}   # evaluated, with the IK
        ik.influence = 0.0
        rig.pose.bones[H].matrix = A @ mats[H]
        bpy.context.view_layer.update()
        if w_hand > 0:
            for nm in ('mixamorig:%sArm' % FALL, 'mixamorig:%sForeArm' % FALL):
                rig.pose.bones[nm].matrix = A @ mats[nm]
                bpy.context.view_layer.update()
        vals.append({pb.name: (pb.location.copy(), pb.rotation_quaternion.copy()) for pb in rig.pose.bones})
    NAME = 'Death' + SIDE
    act = bpy.data.actions.new(NAME)
    rig.animation_data.action = act
    for f, v in enumerate(vals):
        for pb in rig.pose.bones:
            pb.location, pb.rotation_quaternion = v[pb.name]
            pb.keyframe_insert('location', frame=f)
            pb.keyframe_insert('rotation_quaternion', frame=f)
    act.use_fake_user = True
    print('baked', NAME)

    set_action(rig, act.name)
    sc.frame_set(M['end'])
    info = {'marks': M, 'lift': lift, 'pivot': list(pivot), 'th_end': math.degrees(th_end), 'roll': roll, 'phi': math.degrees(PHI)}
    info['head'] = list(rig.matrix_world @ rig.pose.bones['mixamorig:Head'].head)
    print('head at the end', SIDE, info['head'])
    json.dump(info, open(os.path.join(OUT, 'death-%s.json' % SIDE), 'w'), indent=1)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(os.path.join(OUT, 'death-%s.blend' % SIDE)))

    # ------------------------------------------------------------ export the rig with only this clip
    for a in list(bpy.data.actions):
        if a.name != NAME:
            bpy.data.actions.remove(a)
    rig.animation_data.action = None
    pb_fore.constraints.remove(ik)
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(os.path.join(OUT, 'death-%s.glb' % SIDE)), export_format='GLB',
                              use_selection=True, export_animations=True, export_animation_mode='ACTIONS',
                              export_force_sampling=True, export_frame_step=1, export_optimize_animation_size=False,
                              export_skins=False, export_def_bones=False, export_yup=True)
    print('exported', SIDE)


if ARGS[0] == 'body':
    build_body(ARGS[1], ARGS[2], ARGS[3], int(ARGS[4]) if len(ARGS) > 4 else 26000)
elif ARGS[0] == 'dump':
    dump(ARGS[1], ARGS[2])
elif ARGS[0] == 'death' and ARGS[1] in ('L', 'R'):
    death(ARGS[1], ARGS[2])
else:
    sys.exit('usage: body SCULPT.glb PLATES.glb BODY.blend [TRIS] | dump PLATES.glb OUT_DIR | death L|R OUT_DIR')
