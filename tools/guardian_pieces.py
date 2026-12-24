"""The guardian's body as rigid stone pieces on guardian_rig: an interface. A source model and a table of cut rules
go in; out comes one skinned mesh with fixed piece names, bones, binding and joint cores, so a new body drops in by
the same names. Stills of it come from `render`.

CONTRACT (what the game may rely on; a new source must keep it)
- One skinned mesh `guardian_body` on `guardian_rig` (rig from public/guardian.glb, its clip `Kneel` exported with it;
  the rig node is scaled by SCALE = .9, so the rest pose stands about 9.3 m, feet at the origin, facing +Z in glTF, -Y in Blender).
- At most 20 000 triangles, one material `guardian_stone` (the sculpt's occlusion and normal images), one UV map.
- Every vertex has weight 1.0 to exactly one bone: a piece never stretches, any pose parts the pieces at the joints.
- Pieces, in index order (index = `_PIECE`, and vertex colour alpha * 32), each with its one bone (mixamorig:<bone>):
     0 head Head            1 chest Spine2          2 belly Spine           3 hips Hips
     4 mantle_back Spine2   5 mantle_l LeftShoulder 6 mantle_r RightShoulder
     7 arm_l LeftArm        8 forearm_l LeftForeArm 9 hand_l LeftHand
    10 arm_r RightArm      11 forearm_r RightForeArm 12 hand_r RightHand
    13 robe_front_l LeftUpLeg  14 robe_side_l LeftUpLeg  15 robe_back_l LeftUpLeg
    16 robe_front_r RightUpLeg 17 robe_side_r RightUpLeg 18 robe_back_r RightUpLeg
    19 thigh_l LeftUpLeg   20 shin_l LeftLeg       21 foot_l LeftFoot
    22 thigh_r RightUpLeg  23 shin_r RightLeg      24 foot_r RightFoot
  Joint cores and rubble carry the index of the piece they hang on (hide a piece, its core and rubble go with it):
  neck core on chest, waist cores on belly and hips, shoulder core on mantle_*, elbow on arm_*, wrist on forearm_*,
  hip cores on hips, knee on thigh_*, ankle on shin_*; rubble on belly and mantle_*.
- Per-vertex attributes: `_PIECE` (float, POINT) = piece index; colour attribute `Color` (FLOAT_COLOR, CORNER):
  R = 1 stone, .35 dark stone core (joint balls, sunk cores of the breaks); G = .12 tint; B = 1 on the thin glowing
  lip of a break (the game lights it violet), else 0; A = piece index / 32.
- Every piece is closed (no open edges once the corners are welded). New parts point their UVs at one texel of the
  atlas where the normal map is flat and the occlusion light; source pieces keep the source's UVs.

THE INPUT
  build <source.glb> <rig.glb> <out.glb> [rules.json]
The source is any glb with the body mesh (`mesh` rule) and the `guardian_stone` material on it. Its points are cut
in the pose `pose` (a clip of the rig, or "rest" if the source already stands in the rig's rest pose), carried by
their bone into its bind space, shaped, capped, and bound. Pieces the source does not give are built as stand-ins
(STAND_INS: chest, belly, hips, the six robe slabs, thighs, shins, feet); the others must come from the source.
rules.json is merged over RULES key by key:
- mesh: name of the source mesh. pose: clip name or "rest". decimate: first triangle target for the source (lowered
  until the total fits).
- from_source: piece names taken from the source (contract names only); every other piece is a stand-in.
- segments: [label, boneA, boneB, radius, slack?]: a point takes the label of the least distance to the bone segment
  less radius (boneB missing: boneA's tail); with slack, a point farther than radius + slack is dropped. Labels that
  are not piece names (torso, cloak, drop) are dropped unless a chain or region turns them into one.
  segments_below with split_z: points under split_z use that table instead.
- chains: {members, start, cuts}: a point labelled one of members restarts as start, then each cut
  [piece, at, dirs] passed moves it on: `at` is [bone] (its head) or [boneA, boneB, t] (between the heads), the
  plane's normal the sum of the bone directions in dirs ([boneA, boneB] = from head A to head B).
- regions: {from, into, bone, over}: a point labelled `from` whose place in `bone`'s rest space is over every given
  axis value becomes `into`.
- shell: {piece: z}: a thin piece (cloth): faces under rest height z are dropped and it gets a back face
  shell_depth under its skin; else the piece's open cuts get a sunk cap (glowing lip, dark core).
- shape: {piece: [radial, along]}: scale about its bone's rest head, across and along the bone.
- tilt: {piece: degrees}: turn about the rest X axis through its bone's head.

THE STAND-IN (RULES as given, approach B): from the kneeling sculpt the head, mantle, arms, forearms and hands; the
rest built for standing: lofted chest and belly with carved pecs, a carved belt on the hips, six hanging robe slabs on
the thighs, thighs, shins with greaves, heavy boots, dark stone balls in every joint, a little floating rubble.

Rebuild (decode the rig first: Blender's importer does not read Meshopt):
npx -y @gltf-transform/cli@4.5.1 copy public/guardian-body.glb .local/guardian/guardian-raw.glb
blender -b --factory-startup --python-exit-code 1 -P tools/guardian_pieces.py -- build C:/projects/my/ruin-isle/.local/concepts/keeper/guardian/sculpt/statue-kneel.glb .local/guardian/guardian-raw.glb .local/guardian/guardian-standing.glb [rules.json]
blender -b --factory-startup --python-exit-code 1 -P tools/guardian_pieces.py -- render .local/guardian/guardian-standing.glb <absolute folder> [stand,walk,throw,armless,kneel]
npx -y @gltf-transform/cli@4.5.1 meshopt --level high .local/guardian/guardian-standing.glb .local/guardian/guardian-standing-meshopt.glb
The render writes standing-{stand,walk,throw,armless}-{lit,shape}.png, standing-kneel-lit.png and standing-sheet.png
(silhouettes above, lit below). The folder must be absolute (Blender reads a relative one from C:\\).

THE COLOSSUS (a whole untextured Tripo statue standing in its own stance; rules tools/guardian_pieces.colossus.json)
  raw <statue.glb> <folder> <rules.json>                 four flat grey sides (colossus-raw-*.png and its sheet)
  cutview <statue.glb> <rig.glb> <folder> <rules.json>   the cut, a colour per piece, four sides (colossus-cut-*.png)
  colossus <statue.glb> <rig.glb> <out.glb> <rules.json> the body
  pictures <out.glb> <folder>                            colossus-{stand,walk,throw,armless}-{lit,shape}.png, colossus-sheet.png
The statue is turned (`turn`, degrees about Z, so it faces -Y) and scaled to `tall` (10 m in the rig's space, 9 m in
the game). The rig is posed into its stance by `aim` ([bone, joint]: each bone, parents first, turned to point at
that joint of the statue; *Left* rows are mirrored), kept as the clip `Stand`; the rest is not changed. Each high face
takes a piece from `cut` ({piece, segs [[a, b, radius]...], where {axis: [lo, hi]}, mirror}): the least distance to
the piece's segments less the radius, plus a fine for leaving its box; then rounds weighted by `beta` move each border
onto a concave crease of the statue; runs under `min_island` faces join their neighbour. The whole statue is then
decimated at once (every face keeps its piece, so neighbours share one border), the borders settle again on the light
mesh, and the pieces part: each border sinks a `groove`, then a glowing `lip` and a dark core sunk `core_depth` along
the surface's inward normal close it. Dark stone balls (`joints`: [point, radius, piece]) fill the joints. UVs: smart
project on a smoothed twin of the light mesh (the light stone itself is too faceted), scaled by the true surface and
packed; caps and cores point at a corner painted flat and light. Normal (`normal_size`) and occlusion
(`occlusion_size`) maps are baked in Cycles from the high mesh, the light one hidden from every ray; then each piece is
carried by its bone into the rest pose and bound. The budget (`triangles`) is met by shrinking the decimation target.
Rebuild (absolute folders):
G=C:/Users/ficac/.t3/worktrees/ruin-isle/game-vigil-duels-fd4e51afe527e4eb/.local/guardian
S=C:/projects/my/ruin-isle/.local/concepts/keeper/guardian/colossus/tripo/colossus-standing.glb
blender -b --factory-startup --python-exit-code 1 -P tools/guardian_pieces.py -- raw $S $G tools/guardian_pieces.colossus.json
blender -b --factory-startup --python-exit-code 1 -P tools/guardian_pieces.py -- colossus $S $G/guardian-raw.glb $G/guardian-colossus.glb tools/guardian_pieces.colossus.json
blender -b --factory-startup --python-exit-code 1 -P tools/guardian_pieces.py -- pictures $G/guardian-colossus.glb $G
npx -y @gltf-transform/cli@4.5.1 meshopt --level high $G/guardian-colossus.glb $G/guardian-colossus-meshopt.glb

Last step for public/guardian.glb (keeps the first launch under 6.5 MB of models, pictures and sounds). The colossus is
compressed alone, then `ship` lays the base's still copies in as their own Meshopt bytes (not encoded again):
  X="npx -y @gltf-transform/cli@4.5.1"
  $X quantize $G/guardian-colossus.glb q.glb
  $X resize q.glb a.glb --width 512 --height 512 --pattern colossus_normal
  $X resize a.glb b.glb --width 256 --height 256 --pattern colossus_occlusion
  $X jpeg b.glb c.glb --quality 50 --pattern "colossus_*"
  $X meshopt --level high c.glb m.glb
  blender -b --factory-startup --python-exit-code 1 -P tools/guardian_pieces.py -- ship m.glb <base public/guardian.glb> public/guardian.glb
  uv run --no-project python -I tools/glb_unmap.py public/guardian.glb public/guardian.glb public
  then split it: the body with its clips into public/guardian-body.glb, the still copies stay (tools/glb_split.py)
The last step extracts the 512/256 phone JPEGs to public/colossus-normal-512.jpg and public/colossus-occlusion-256.jpg,
then removes both images from the GLB without re-encoding any geometry. All colossus maps load after the first picture.
The full maps for a later load (the computer, after the first picture): the colossus' own colossus_normal (1024) and
colossus_occlusion (512) at JPEG 80, their bytes as public/colossus-normal.jpg and public/colossus-occlusion.jpg
(glTF image order: flipY false, like the still maps):
  $X jpeg $G/guardian-colossus.glb maps.glb --quality 80 --pattern "colossus_*"   (then copy each image's bytes out)
"""
import math
import random
import sys
import time
from collections import Counter, defaultdict

import bmesh
import bpy
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
LIMIT = 20000
M = 'mixamorig:'
SCALE = .9
DARK = .35
T0 = time.time()


def say(*a):
    print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


PIECES = [
    ('head', 'Head'), ('chest', 'Spine2'), ('belly', 'Spine'), ('hips', 'Hips'), ('mantle_back', 'Spine2'),
    ('mantle_l', 'LeftShoulder'), ('mantle_r', 'RightShoulder'),
    ('arm_l', 'LeftArm'), ('forearm_l', 'LeftForeArm'), ('hand_l', 'LeftHand'),
    ('arm_r', 'RightArm'), ('forearm_r', 'RightForeArm'), ('hand_r', 'RightHand'),
    ('robe_front_l', 'LeftUpLeg'), ('robe_side_l', 'LeftUpLeg'), ('robe_back_l', 'LeftUpLeg'),
    ('robe_front_r', 'RightUpLeg'), ('robe_side_r', 'RightUpLeg'), ('robe_back_r', 'RightUpLeg'),
    ('thigh_l', 'LeftUpLeg'), ('shin_l', 'LeftLeg'), ('foot_l', 'LeftFoot'),
    ('thigh_r', 'RightUpLeg'), ('shin_r', 'RightLeg'), ('foot_r', 'RightFoot'),
]
INDEX = {name: i for i, (name, _) in enumerate(PIECES)}

# The cut rules of the stand-in source (the kneeling sculpt). A rules JSON file given to `build` is merged over this,
# key by key; see the docstring for each key.
RULES = {
    'mesh': 'statue_near',
    'pose': 'Kneel',
    'decimate': 15000,
    'from_source': ['head', 'mantle_back', 'mantle_l', 'mantle_r', 'arm_l', 'forearm_l', 'hand_l',
                    'arm_r', 'forearm_r', 'hand_r'],
    'split_z': .40 * 8.6,
    'segments': [['torso', 'Spine', 'Neck', 1.15], ['torso', 'Neck', 'Head', .55], ['head', 'Head', 'HeadTop_End', .75]],
    'segments_below': [['cloak', 'Hips', 'Spine', .9]],
    'chains': [
        {'members': ['torso', 'head'], 'start': 'torso',
         'cuts': [['head', ['Neck', 'Head', .45], [['Neck', 'Head']]]]},
    ],
    'regions': [{'from': 'torso', 'into': 'mantle_back', 'bone': 'Spine1', 'over': {'y': .95, 'z': 6.4}}],
    'shell': {'mantle_l': 6.75, 'mantle_r': 6.75, 'mantle_back': 6.5},
    'shell_depth': .13,
    'shape': {'head': [.86, .86], 'mantle_l': [1.32, 1.42], 'mantle_r': [1.32, 1.42], 'mantle_back': [1.25, 1.05],
              'arm_l': [1.15, 1.0], 'arm_r': [1.15, 1.0], 'forearm_l': [1.32, 1.05], 'forearm_r': [1.32, 1.05],
              'hand_l': [1.3, 1.3], 'hand_r': [1.3, 1.3]},
    'tilt': {'head': 14},
}
for side, s_ in (('Left', 'l'), ('Right', 'r')):
    RULES['segments'] += [['mantle_' + s_, side + 'Shoulder', side + 'Arm', .7],
                          ['arm_' + s_, side + 'Arm', side + 'ForeArm', .5, .4],
                          ['forearm_' + s_, side + 'ForeArm', side + 'Hand', .42, .4],
                          ['hand_' + s_, side + 'Hand', side + 'HandMiddle4', .3, .6]]
    RULES['segments_below'] += [['cloak', side + 'UpLeg', side + 'Leg', .75], ['cloak', side + 'Leg', side + 'Foot', .6],
                                ['cloak', side + 'Foot', side + 'Toe_End', .45]]
    RULES['chains'].append({
        'members': ['arm_' + s_, 'forearm_' + s_, 'hand_' + s_], 'start': 'mantle_' + s_,
        'cuts': [['arm_' + s_, [side + 'Arm'], [[side + 'Shoulder', side + 'Arm']]],
                 ['forearm_' + s_, [side + 'ForeArm'], [[side + 'Arm', side + 'ForeArm'], [side + 'ForeArm', side + 'Hand']]],
                 ['hand_' + s_, [side + 'Hand'], [[side + 'ForeArm', side + 'Hand'], [side + 'Hand', side + 'HandMiddle4']]]]})


STAND_INS = {'chest', 'belly', 'hips', 'robe_front_l', 'robe_side_l', 'robe_back_l', 'robe_front_r', 'robe_side_r',
             'robe_back_r', 'thigh_l', 'shin_l', 'foot_l', 'thigh_r', 'shin_r', 'foot_r'}


def load_rules(path):
    import copy
    import json
    rules = copy.deepcopy(RULES)
    if path:
        with open(path, encoding='utf-8') as f:
            rules.update(json.load(f))
    unknown = [p for p in rules['from_source'] if p not in INDEX]
    if unknown:
        raise SystemExit(f'rules name pieces outside the contract: {unknown}')
    missing = [p for p, _ in PIECES if p not in STAND_INS and p not in rules['from_source']]
    if missing:
        raise SystemExit(f'these pieces have no stand-in and must come from the source: {missing}')
    return rules


def mantle_solid(piece, rp, tris, uvs, flat, low, T=.13):
    """The mantle is cloth thin in the sculpt: keep its upper part and give it a back face T under its skin, an
    underside of the same stone, and round each open edge a thin glowing lip, then dark stone."""
    keep = [t for t in range(len(tris)) if min(rp[k].z for k in tris[t]) > low]
    tris = [tris[t] for t in keep]
    uvs = [uvs[t] for t in keep]
    nrm = [Vector() for _ in rp]
    for a, b, c in tris:
        n = (rp[b] - rp[a]).cross(rp[c] - rp[a])
        for k in (a, b, c):
            nrm[k] += n
    P = list(rp)
    inner, mid = {}, {}
    for k in sorted({k for t in tris for k in t}):
        n = nrm[k].normalized()
        inner[k] = len(P)
        P.append(rp[k] - n * T)
        mid[k] = len(P)
        P.append(rp[k] - n * T * .12)
    out, ouv, g, d = list(tris), list(uvs), [0] * len(tris), [0] * len(tris)
    for (a, b, c), uvt in zip(tris, uvs):
        out.append((inner[a], inner[c], inner[b]))
        ouv.append((uvt[0], uvt[2], uvt[1]))
        g.append(0)
        d.append(0)
    directed = set()
    for a, b, c in tris:
        directed |= {(a, b), (b, c), (c, a)}
    for a, b in directed:
        if (b, a) in directed:
            continue
        for tri, gl, dk in (((b, a, mid[a]), 1, 0), ((b, mid[a], mid[b]), 1, 0),
                            ((mid[b], mid[a], inner[a]), 0, 1), ((mid[b], inner[a], inner[b]), 0, 1)):
            out.append(tri)
            ouv.append((flat, flat, flat))
            g.append(gl)
            d.append(dk)
    return P, out, g, d, ouv


def segment_distance(p, a, b):
    ab = b - a
    t = max(0, min(1, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length


def set_kneel(rig, clip='Kneel'):
    action = bpy.data.actions[clip]
    rig.animation_data_create()
    rig.animation_data.action = action
    if hasattr(rig.animation_data, 'action_slot') and action.slots:
        rig.animation_data.action_slot = action.slots[0]
    bpy.context.scene.frame_set(int(action.frame_range[0]))
    bpy.context.view_layer.update()


class Body:
    """Triangles with per-corner UV and per-face glow / dark, per-vertex piece."""

    def __init__(self, flat_uv):
        self.verts, self.faces, self.uv, self.glow, self.dark, self.piece = [], [], [], [], [], []
        self.tris = Counter()
        self.flat_uv = flat_uv

    def add(self, piece, pts, tris, glow=None, dark=None, uvs=None):
        """pts in rest space; tris index pts; glow/dark per tri; normals made consistent and outward here."""
        bm = bmesh.new()
        bv = [bm.verts.new(p) for p in pts]
        made = []
        for t, tri in enumerate(tris):
            if len(set(tri)) < 3:
                continue
            try:
                f = bm.faces.new([bv[k] for k in tri])
            except ValueError:
                continue
            f.index = t
            made.append((f, t))
        bm.faces.index_update()
        order = {f: t for f, t in made}
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        base = len(self.verts)
        index = INDEX[piece]
        for p in pts:
            self.verts.append(Vector(p))
            self.piece.append(index)
        for f in bm.faces:
            t = order[f]
            ids = [v.index for v in f.verts]
            orig = tris[t]
            self.faces.append(tuple(base + k for k in ids))
            if uvs is not None:
                pos = {k: c for c, k in enumerate(orig)}
                self.uv.append(tuple(uvs[t][pos[k]] for k in ids))
            else:
                self.uv.append((self.flat_uv,) * 3)
            self.glow.append(glow[t] if glow else 0)
            self.dark.append(dark[t] if dark else 0)
            self.tris[piece] += 1
        bm.free()


# ---------------------------------------------------------------- shapes of the new parts
def ring(c, u, v, w, d, n=16, e=3.2, rng=None, rough=0.0, front=1.0, tweak=None):
    """A rounded section (superellipse) round c in the plane u, v; CCW about u x v."""
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n
        ca, sa = math.cos(a), math.sin(a)
        x = w * math.copysign(abs(ca) ** (2 / e), ca)
        y = d * math.copysign(abs(sa) ** (2 / e), sa)
        if y < 0:
            y *= front
        if tweak:
            x, y = tweak(a, x, y)
        p = c + u * x + v * y
        if rng and rough:
            p += Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * rough
        out.append(p)
    return out


def loft(rings, start='glow', end='glow', rng=None):
    """Closed solid through rings; each end: 'flat' cap, or 'glow' (a thin glowing lip, then a dark sunk core)."""
    pts, tris, glow, dark = [], [], [], []
    idx = []
    for r in rings:
        idx.append(list(range(len(pts), len(pts) + len(r))))
        pts.extend(r)
    n = len(rings[0])
    for a, b in zip(idx, idx[1:]):
        for i in range(n):
            j = (i + 1) % n
            tris += [(a[i], a[j], b[j]), (a[i], b[j], b[i])]
            glow += [0, 0]
            dark += [0, 0]
    for which, kind in ((0, start), (-1, end)):
        r = idx[which]
        rp = [pts[k] for k in r]
        c = sum(rp, Vector()) / n
        other = sum(rings[1 if which == 0 else -2], Vector()) / n
        inward = (other - c).normalized()
        if kind == 'flat':
            ci = len(pts)
            pts.append(c)
            for i in range(n):
                tris.append((ci, r[i], r[(i + 1) % n]))
                glow.append(0)
                dark.append(0)
            continue
        size = sum((p - c).length for p in rp) / n
        lip = []
        for p in rp:
            q = c + (p - c) * .9 + inward * (.05 + .03 * (rng.random() if rng else .5))
            lip.append(len(pts))
            pts.append(q)
        core = []
        for k in lip:
            q = c + (pts[k] - c) * .55 + inward * (.10 + .08 * (rng.random() if rng else .5)) * min(1.5, size)
            core.append(len(pts))
            pts.append(q)
        ci = len(pts)
        pts.append(c + inward * .22 * min(1.5, size))
        for i in range(n):
            j = (i + 1) % n
            tris += [(r[i], r[j], lip[j]), (r[i], lip[j], lip[i])]
            glow += [1, 1]
            dark += [0, 0]
            tris += [(lip[i], lip[j], core[j]), (lip[i], core[j], core[i]), (core[i], core[j], ci)]
            glow += [0, 0, 0]
            dark += [1, 1, 1]
    return pts, tris, glow, dark


def frame(axis):
    axis = axis.normalized()
    side = Vector((1, 0, 0)) if abs(axis.x) < .8 else Vector((0, 1, 0))
    u = (side - axis * side.dot(axis)).normalized()
    v = axis.cross(u)
    return u, v


def limb(a, b, stations, rng, n=14, e=2.6, start='glow', end='glow', front=1.0):
    """Stations: (t along a->b, half width, half depth); u is the side (x), v the front-back."""
    axis = (b - a).normalized()
    u, v = frame(axis)
    if v.y > 0:                      # keep v pointing back (+Y) so 'front' squashes the -Y face
        pass
    rings = [ring(a.lerp(b, t), u, v, w, d, n, e, rng, .015, front) for t, w, d in stations]
    return loft(rings, start, end, rng)


def ball(c, r, rng, n=8, m=6):
    pts, tris = [], []
    pts.append(c + Vector((0, 0, r)))
    for i in range(1, m):
        th = math.pi * i / m
        for j in range(n):
            ph = 2 * math.pi * j / n
            k = r * (1 + rng.uniform(-.08, .08))
            pts.append(c + Vector((math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th))) * k)
    pts.append(c - Vector((0, 0, r)))
    last = len(pts) - 1
    for j in range(n):
        tris.append((0, 1 + j, 1 + (j + 1) % n))
    for i in range(m - 2):
        for j in range(n):
            a, b = 1 + i * n + j, 1 + i * n + (j + 1) % n
            a2, b2 = a + n, b + n
            tris += [(a, a2, b2), (a, b2, b)]
    for j in range(n):
        tris.append((last, 1 + (m - 2) * n + (j + 1) % n, 1 + (m - 2) * n + j))
    return pts, tris, None, [1] * len(tris)


def rock(c, r, rng):
    pts, tris, _, _ = ball(c, r, rng, 5, 4)
    pts = [c + (p - c) * Vector((rng.uniform(.7, 1.3), rng.uniform(.7, 1.3), rng.uniform(.7, 1.3))) for p in pts]
    return pts, tris, None, None


def slab(phi0, phi1, z_top, z_low, rng, cy=.12, sx=1.0, sy=.8, nu=9, nv=9):
    """One robe slab: an arc of a flaring skirt, outer folds, tapered, its lower edge broken."""
    def r_in(z):
        t = (z_top - z) / (z_top - 1.6)
        return 1.08 + .3 * max(0, min(1, t)) ** .8
    lows = []
    for i in range(nu + 1):
        lows.append(z_low + rng.uniform(-.28, .28) + (.18 if i % 3 == 1 else 0))
    O, I = [], []
    folds = rng.uniform(0, 6.28)
    for i in range(nu + 1):
        u = i / nu
        phi = phi0 + (phi1 - phi0) * u
        edge = min(u, 1 - u)
        col_o, col_i = [], []
        for k in range(nv + 1):
            t = k / nv
            z = z_top + (lows[i] - z_top) * t
            ri = r_in(z)
            thick = .32 - .08 * t
            fold = (.06 + .12 * t) * math.sin(folds + phi * 11.0) + .04 * math.sin(phi * 23 + 1.3)
            chamfer = -.10 * max(0, 1 - edge * 9) if edge < .12 else 0
            top_round = -.08 * max(0, 1 - t * 6)
            ro = ri + thick + fold + chamfer + top_round
            ri2 = ri + .03 * math.sin(folds + phi * 11.0)
            dirx, diry = math.sin(phi) * sx, -math.cos(phi) * sy
            col_o.append(Vector((dirx * ro, cy + diry * ro, z)))
            col_i.append(Vector((dirx * ri2, cy + diry * ri2, z)))
        O.append(col_o)
        I.append(col_i)
    pts, tris = [], []
    oid = [[0] * (nv + 1) for _ in range(nu + 1)]
    iid = [[0] * (nv + 1) for _ in range(nu + 1)]
    for i in range(nu + 1):
        for k in range(nv + 1):
            oid[i][k] = len(pts)
            pts.append(O[i][k])
            iid[i][k] = len(pts)
            pts.append(I[i][k])
    def quad(a, b, c, d):
        tris.extend([(a, b, c), (a, c, d)])
    for i in range(nu):
        for k in range(nv):
            quad(oid[i][k], oid[i + 1][k], oid[i + 1][k + 1], oid[i][k + 1])
            quad(iid[i][k], iid[i][k + 1], iid[i + 1][k + 1], iid[i + 1][k])
    for i in range(nu):
        quad(oid[i][0], iid[i][0], iid[i + 1][0], oid[i + 1][0])
        quad(oid[i][nv], oid[i + 1][nv], iid[i + 1][nv], iid[i][nv])
    for k in range(nv):
        quad(oid[0][k], oid[0][k + 1], iid[0][k + 1], iid[0][k])
        quad(oid[nu][k], iid[nu][k], iid[nu][k + 1], oid[nu][k + 1])
    return pts, tris, None, None


def flat_texel(material):
    """The UV of a texel where the normal map is flat and the occlusion light."""
    import numpy as np
    imgs = {}
    for n in material.node_tree.nodes:
        if n.bl_idname == 'ShaderNodeTexImage' and n.image:
            imgs['normal' if 'normal' in n.image.name else 'occ'] = n.image
    def arr(im):
        w, h = im.size
        a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)
        return a
    nrm, occ = arr(imgs['normal']), arr(imgs['occ'])
    best, at = 9, (.5, .5)
    for gy in range(4, 124):
        for gx in range(4, 124):
            u, v = gx / 128, gy / 128
            ny, nx = int(v * nrm.shape[0]), int(u * nrm.shape[1])
            oy, ox = int(v * occ.shape[0]), int(u * occ.shape[1])
            patch = nrm[ny - 3:ny + 4, nx - 3:nx + 4, :3]
            o = occ[oy - 2:oy + 3, ox - 2:ox + 3, 0]
            dev = np.abs(patch - np.array([.5, .5, 1.0])).mean() + patch.std()
            score = dev + .6 * (1 - o.mean()) + o.std()
            if score < best:
                best, at = score, (u, v)
    say('flat texel', at, 'score', round(float(best), 3))
    return at


def build(sculpt, rigged, out, target, rules):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=rigged)
    for o in list(bpy.data.objects):
        if o.name != 'guardian_rig':
            bpy.data.objects.remove(o)
    rig = bpy.data.objects['guardian_rig']
    known = set(bpy.data.objects)
    source_name = rules['mesh']
    bpy.ops.import_scene.gltf(filepath=sculpt, merge_vertices=True)
    for o in [o for o in bpy.data.objects if o not in known and o.name != source_name]:
        bpy.data.objects.remove(o)
    statue = bpy.data.objects[source_name]
    material = statue.data.materials[0]
    flat = flat_texel(material)
    if len(statue.data.polygons) > target:
        m = statue.modifiers.new('d', 'DECIMATE')
        m.ratio = target / len(statue.data.polygons)
        with bpy.context.temp_override(object=statue):
            bpy.ops.object.modifier_apply(modifier='d')
    say('sculpt', len(statue.data.polygons), 'faces')
    rest_head = {b.name: rig.matrix_world @ b.head_local for b in rig.data.bones}
    rest_tail = {b.name: rig.matrix_world @ b.tail_local for b in rig.data.bones}
    if rules['pose'] != 'rest':
        set_kneel(rig, rules['pose'])
    pose = rig.pose.bones
    skin = {pb.name: rig.matrix_world @ pb.matrix @ pb.bone.matrix_local.inverted() @ rig.matrix_world.inverted() for pb in pose}
    unskin = {name: m.inverted() for name, m in skin.items()}
    head = {pb.name: rig.matrix_world @ pb.head for pb in pose}
    tail = {pb.name: rig.matrix_world @ pb.tail for pb in pose}
    def segs(table):
        out = []
        for row in table:
            piece, a, b, radius = row[:4]
            out.append((piece, head[M + a], head[M + b] if M + b in head else tail[M + a], radius, row[4] if len(row) > 4 else None))
        return out
    upper, lower = segs(rules['segments']), segs(rules['segments_below'] or rules['segments'])
    split_z = rules['split_z'] if rules['segments_below'] else -1e9
    rng = random.Random(7)
    mesh = statue.data
    kneel = [statue.matrix_world @ v.co for v in mesh.vertices]
    facing = [(statue.matrix_world.to_3x3() @ v.normal).normalized() for v in mesh.vertices]
    uv = mesh.uv_layers[0].data

    def bone_dir(a, b=None):
        end = head[M + b] if b and M + b in head else tail[M + a]
        return (end - head[M + a]).normalized()

    def point(spec):
        if len(spec) == 1:
            return head[M + spec[0]]
        return head[M + spec[0]].lerp(head[M + spec[1]], spec[2])

    chains = []
    for ch in rules['chains']:
        cuts = []
        for name, at, dirs in ch['cuts']:
            n = sum((bone_dir(*d) for d in dirs), Vector())
            cuts.append((name, point(at), n.normalized()))
        chains.append((set(ch['members']), ch['start'], cuts))
    label = []
    for p in kneel:
        table = lower if p.z < split_z else upper
        best = min(table, key=lambda s: segment_distance(p, s[1], s[2]) - s[3])
        piece = best[0]
        if best[4] is not None and segment_distance(p, best[1], best[2]) > best[3] + best[4]:
            piece = 'drop'              # lay on the segment only in the source pose (drape, a held thing)
        for members, start, cuts in chains:
            if piece in members:
                piece = start
                for name, at, n in cuts:
                    if (p - at).dot(n) > 0:
                        piece = name
                break
        for region in rules['regions']:
            if piece == region['from']:
                q = unskin[M + region['bone']] @ p
                if all(getattr(q, axis) > value for axis, value in region['over'].items()):
                    piece = region['into']
        label.append(piece)
    near_v = [[] for _ in mesh.vertices]
    for e in mesh.edges:
        a, b = e.vertices
        near_v[a].append(b)
        near_v[b].append(a)
    for _ in range(4):
        new = list(label)
        for k, nb in enumerate(near_v):
            if nb:
                best, n = Counter(label[j] for j in nb).most_common(1)[0]
                if best != label[k] and n >= .6 * len(nb):
                    new[k] = best
        label = new
    face_label = [Counter(label[k] for k in p.vertices).most_common(1)[0][0] for p in mesh.polygons]
    edge_faces = defaultdict(list)
    for p in mesh.polygons:
        for key in p.edge_keys:
            edge_faces[key].append(p.index)
    around = [[f for key in p.edge_keys for f in edge_faces[key] if f != p.index] for p in mesh.polygons]
    for _ in range(12):
        new = list(face_label)
        for f, near in enumerate(around):
            c = Counter(face_label[g] for g in near)
            if c:
                best, n = c.most_common(1)[0]
                if n >= 2 and best != face_label[f]:
                    new[f] = best
        face_label = new
    seen = [False] * len(face_label)
    for f in range(len(face_label)):
        if seen[f]:
            continue
        island, stack, border = [], [f], Counter()
        seen[f] = True
        while stack:
            g = stack.pop()
            island.append(g)
            for h in around[g]:
                if face_label[h] == face_label[f]:
                    if not seen[h]:
                        seen[h] = True
                        stack.append(h)
                else:
                    border[face_label[h]] += 1
        if len(island) < 60 and border:
            for g in island:
                face_label[g] = border.most_common(1)[0][0]
    say('faces', Counter(face_label))
    seam = defaultdict(list)
    for key, fs in edge_faces.items():
        if len({face_label[f] for f in fs}) > 1:
            seam[key[0]].append(key[1])
            seam[key[1]].append(key[0])
    for _ in range(8):
        moved = {k: kneel[k] * .5 + (kneel[nb[0]] + kneel[nb[1]]) * .25 for k, nb in seam.items() if len(nb) == 2}
        for k, q in moved.items():
            kneel[k] = q

    # Per-piece shaping in rest space, about the bone's rest head: radial r, along the bone a.
    shape = rules['shape']

    def to_rest(piece, p):
        bone = M + dict(PIECES)[piece]
        q = unskin[bone] @ p
        r, a = shape.get(piece, (1, 1))
        h = rest_head[bone]
        ax = (rest_tail[bone] - h).normalized()
        d = q - h
        along_ = ax * d.dot(ax)
        q = h + along_ * a + (d - along_) * r
        if piece in rules['tilt']:      # degrees about the rest X axis through the bone head (+ tips forward)
            q = h + Matrix.Rotation(math.radians(rules['tilt'][piece]), 3, 'X') @ (q - h)
        return q

    body = Body(flat)
    by_piece = defaultdict(list)
    for p in mesh.polygons:
        by_piece[face_label[p.index]].append(p)
    from_source = set(rules['from_source'])
    for piece in [n for n, _ in PIECES if n in from_source]:
        polys = by_piece.get(piece, [])
        local, pts, tris, uvs, vert_uv, orig = {}, [], [], [], {}, []
        for p in polys:
            ids = []
            for k, li in zip(p.vertices, p.loop_indices):
                if k not in local:
                    local[k] = len(pts)
                    pts.append(kneel[k])
                    orig.append(k)
                ids.append(local[k])
                vert_uv[local[k]] = tuple(uv[li].uv)
            puv = [tuple(uv[li].uv) for li in p.loop_indices]
            for t in range(1, len(ids) - 1):
                tris.append((ids[0], ids[t], ids[t + 1]))
                uvs.append((puv[0], puv[t], puv[t + 1]))
        glow, dark = [0] * len(tris), [0] * len(tris)
        if piece in rules['shell']:
            body.add(piece, *mantle_solid(piece, [to_rest(piece, p) for p in pts], tris, uvs, flat,
                                          rules['shell'][piece], rules['shell_depth']))
            say(piece, body.tris[piece])
            continue
        directed = set()
        for t in tris:
            for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
                directed.add((a, b))
        nxt = defaultdict(list)
        for (a, b) in directed:
            if (b, a) not in directed:
                nxt[a].append(b)
        while nxt:
            start = next(iter(nxt))
            loop, cur = [start], start
            while True:
                b = nxt[cur].pop()
                if not nxt[cur]:
                    del nxt[cur]
                if b == start:
                    break
                loop.append(b)
                cur = b
                if cur not in nxt or len(loop) > 4000:
                    loop = None
                    break
            if not loop or len(loop) < 3:
                continue
            lp = [pts[k] for k in loop]
            c = sum(lp, Vector()) / len(lp)
            newell = Vector()
            for i in range(len(lp)):
                a, b = lp[i], lp[(i + 1) % len(lp)]
                newell += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
            inward = newell.normalized() if newell.length > 1e-9 else Vector((0, 0, -1))
            radius = sum((p - c).length for p in lp) / len(lp)
            depth = max(.05, min(.35, .35 * radius))
            lip, core = [], []
            for k, p in zip(loop, lp):
                q = p - facing[orig[k]] * .05 + (c - p) * .05
                lip.append(len(pts))
                pts.append(q)
            for k in lip:
                q = pts[k] + (c - pts[k]) * .4 + inward * depth * (.5 + .3 * rng.random())
                core.append(len(pts))
                pts.append(q)
            ci = len(pts)
            pts.append(c + inward * depth)
            n = len(loop)
            for i in range(n):
                j = (i + 1) % n
                for tri, g, dk in (((loop[j], loop[i], lip[i]), 1, 0), ((loop[j], lip[i], lip[j]), 1, 0),
                                   ((lip[j], lip[i], core[i]), 0, 1), ((lip[j], core[i], core[j]), 0, 1),
                                   ((core[j], core[i], ci), 0, 1)):
                    tris.append(tri)
                    uvs.append((flat, flat, flat))
                    glow.append(g)
                    dark.append(dk)
        if not tris:
            say('WARNING: the source gives no faces for', piece)
        rest_pts = [to_rest(piece, p) for p in pts]
        body.add(piece, rest_pts, tris, glow, dark, uvs)
        say(piece, body.tris[piece])

    # ---------------------------------------------------------------- built for standing, in rest space
    def stand_in(piece, *geometry):
        if piece not in from_source:
            body.add(piece, *geometry)

    H = rest_head
    B = lambda name: H[M + name]
    rng = random.Random(11)

    def spine_y(z):
        pts = [(4.5, 0.0), (5.92, 0.0), (6.59, .12), (7.19, .28), (8.03, .40), (8.8, .32)]
        for (z0, y0), (z1, y1) in zip(pts, pts[1:]):
            if z <= z1:
                return y0 + (y1 - y0) * max(0, (z - z0) / (z1 - z0))
        return pts[-1][1]

    X, Y = Vector((1, 0, 0)), Vector((0, 1, 0))

    def carve(pecs, groove):
        def tweak(a, x, y):
            if y < 0:
                y -= pecs * math.exp(-((abs(x) - .62) / .38) ** 2)
                y += groove * math.exp(-(x / .14) ** 2)
            return x, y
        return tweak

    def torso(stations, start, end, n=20, e=3.0, front=.92, carved=None):
        rings = []
        for k, (z, w, d) in enumerate(stations):
            c = Vector((0, spine_y(z), z))
            tw = carve(*carved[k]) if carved else None
            rings.append(ring(c, X, Y, w, d, n, e, rng, .012, front, tw))
        return loft(rings, start, end, rng)

    stand_in('chest', *torso([(6.9, 1.0, .76), (7.3, 1.28, .92), (7.75, 1.55, 1.02), (8.1, 1.58, 1.0), (8.4, 1.2, .84),
                              (8.62, .62, .55)], 'glow', 'flat', n=28, e=2.3,
                             carved=[(0, .04), (.1, .09), (.2, .12), (.16, .1), (.05, .05), (0, 0)]))
    stand_in('belly', *torso([(6.05, .9, .68), (6.45, .84, .64), (6.8, .9, .68), (7.1, .98, .72)], 'glow', 'flat', e=2.8))
    stand_in('hips', *torso([(4.75, .9, .68), (5.25, 1.08, .8), (5.75, 1.08, .8), (5.8, 1.22, .9), (5.85, 1.28, .94),
                             (6.0, 1.24, .91), (6.03, 1.28, .94), (6.18, 1.28, .94), (6.22, 1.16, .86), (6.28, .9, .66)],
                            'flat', 'flat', n=22, e=3.4, front=.95))
    # The robe: six slabs; angle 0 is the front (-Y), + toward the left (+X).
    gap = math.radians(3)
    for side, sgn in (('l', 1), ('r', -1)):
        for name, a0, a1, low in (('front', 0, 46, 2.75), ('side', 46, 108, 2.45), ('back', 108, 180, 2.1)):
            p0, p1 = math.radians(a0) + gap, math.radians(a1) - gap
            if sgn < 0:
                p0, p1 = -p1, -p0
            stand_in(f'robe_{name}_{side}', *slab(p0, p1, 5.88, low, rng))
    # Legs.
    for side, s in (('Left', 'l'), ('Right', 'r')):
        hip, knee, ankle = B(side + 'UpLeg'), B(side + 'Leg'), B(side + 'Foot')
        top = hip + (hip - knee).normalized() * .35
        stand_in('thigh_' + s, *limb(top, knee, [(0, .62, .62), (.35, .64, .66), (.75, .55, .58), (.93, .5, .5)], rng,
                                       start='flat', end='glow'))
        stand_in('shin_' + s, *limb(knee, ankle, [(.08, .5, .5), (.3, .56, .6), (.6, .5, .52), (.88, .42, .44), (.97, .4, .42)],
                                      rng, e=2.4, front=.85, start='glow', end='glow'))
        # The boot: sections along the foot (heel +Y to toe -Y), each from the ground up.
        x = ankle.x + (.02 if s == 'l' else -.02)
        stations = [(.62, .46, 1.05), (.35, .58, 1.25), (0.0, .64, 1.1), (-.45, .66, .78), (-.85, .62, .55), (-1.18, .52, .4),
                    (-1.32, .4, .28)]
        rings = []
        for y, w, h in stations:
            c = Vector((x, ankle.y + y, h / 2))
            rings.append(ring(c, X, Vector((0, 0, 1)), w, h / 2, 14, 3.4, rng, .012))
        # the cuff over the ankle
        stand_in('foot_' + s, *loft(rings[::-1], 'flat', 'flat', rng))
        cuff = [ring(Vector((x, ankle.y + .05, z)), X, Y, w, w * 1.05, 14, 3.0, rng, .01) for z, w in ((.9, .56), (1.35, .54), (1.5, .48))]
        stand_in('foot_' + s, *loft(cuff, 'flat', 'glow', rng))
    # Dark stone balls in the joints, each on the bone above the joint.
    for where, r, piece in (('Neck', .4, 'chest'), ('Spine1', .6, 'belly'), ('Spine', .66, 'hips')):
        body.add(piece, *ball(B(where), r, rng))
    for side, s in (('Left', 'l'), ('Right', 'r')):
        for where, r, piece in ((side + 'Arm', .46, 'mantle_' + s), (side + 'ForeArm', .4, 'arm_' + s),
                                (side + 'Hand', .32, 'forearm_' + s), (side + 'UpLeg', .55, 'hips'),
                                (side + 'Leg', .44, 'thigh_' + s), (side + 'Foot', .36, 'shin_' + s)):
            body.add(piece, *ball(B(where), r, rng))
    # Rubble floating by the big gaps.
    for c, r, piece in (((1.3, .1, 6.75), .15, 'belly'), ((-1.25, .3, 6.6), .12, 'belly'),
                        ((2.05, .35, 7.3), .14, 'mantle_l'), ((-2.0, .45, 7.1), .12, 'mantle_r')):
        body.add(piece, *rock(Vector(c), r, rng))

    total = sum(body.tris.values())
    say('PIECE TRIANGLES', dict(body.tris), 'TOTAL', total)
    if total > LIMIT:
        return total
    # Bone-bound pieces: the bind pose is the rest pose, so the rest-space points are the bind points.
    bpy.data.objects.remove(statue)
    out_mesh = bpy.data.meshes.new('guardian_body')
    out_mesh.from_pydata(body.verts, [], body.faces)
    out_mesh.update()
    layer = out_mesh.uv_layers.new(name='UVMap')
    colour = out_mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for f, poly in enumerate(out_mesh.polygons):
        for c, li in enumerate(poly.loop_indices):
            layer.data[li].uv = body.uv[f][c]
            colour.data[li].color = (DARK if body.dark[f] else 1, .12, body.glow[f], body.piece[body.faces[f][c]] / 32)
    out_mesh.color_attributes.active_color_index = 0
    out_mesh.color_attributes.render_color_index = 0
    attr = out_mesh.attributes.new('_PIECE', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', [float(i) for i in body.piece])
    out_mesh.materials.append(material)
    for poly in out_mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new('guardian_body', out_mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = rig
    obj.matrix_parent_inverse = rig.matrix_world.inverted()
    groups = {}
    for k, i in enumerate(body.piece):
        name = M + PIECES[i][1]
        if name not in groups:
            groups[name] = obj.vertex_groups.new(name=name)
        groups[name].add([k], 1.0, 'REPLACE')
    obj.modifiers.new('rig', 'ARMATURE').object = rig
    # Sharp edges by angle: the chiselled planes keep their creases (glTF splits the normals there).
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
        try:
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(34))
        except Exception as error:
            say('no smooth by angle', error)
    rig.scale = (SCALE,) * 3
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_normals=True, export_texcoords=True,
                              export_materials='EXPORT', export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_attributes=True, export_animations=True, export_animation_mode='ACTIONS',
                              export_skins=True, export_morph=False, export_tangents=False)
    say('exported', out)
    return total


# ---------------------------------------------------------------- the stills
SKY = (.010, .016, .045)


def aim(pb, direction):
    want = Vector(direction).normalized()
    now = (pb.matrix.to_3x3() @ Vector((0, 1, 0))).normalized()
    spin = now.rotation_difference(want).to_matrix()
    pb.matrix = Matrix.Translation(pb.matrix.translation) @ (spin @ pb.matrix.to_3x3()).to_4x4()
    bpy.context.view_layer.update()


def twist(pb, degrees, axis='Z'):
    pb.matrix = Matrix.Translation(pb.matrix.translation) @ (Matrix.Rotation(math.radians(degrees), 3, axis) @ pb.matrix.to_3x3()).to_4x4()
    bpy.context.view_layer.update()


def stone_material():
    mat = bpy.data.materials.new('stone')
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    attr = nt.nodes.new('ShaderNodeAttribute')
    attr.attribute_name = 'Color'
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(attr.outputs['Color'], sep.inputs['Color'])
    ramp = nt.nodes.new('ShaderNodeMix')
    ramp.data_type = 'RGBA'
    ramp.inputs['A'].default_value = (.16, .17, .19, 1)
    ramp.inputs['B'].default_value = (.70, .68, .63, 1)
    occlusion = next((i for i in bpy.data.images if 'occlusion' in i.name), None)
    relief = next((i for i in bpy.data.images if 'normal' in i.name), None)
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = occlusion
    tex.image.colorspace_settings.name = 'Non-Color'
    nt.links.new(tex.outputs['Color'], ramp.inputs['Factor'])
    darkmul = nt.nodes.new('ShaderNodeMix')
    darkmul.data_type = 'RGBA'
    darkmul.blend_type = 'MULTIPLY'
    darkmul.inputs['Factor'].default_value = 1
    nt.links.new(ramp.outputs['Result'], darkmul.inputs['A'])
    red = nt.nodes.new('ShaderNodeMath')
    red.operation = 'POWER'
    red.inputs[1].default_value = 2.2
    nt.links.new(sep.outputs['Red'], red.inputs[0])
    nt.links.new(red.outputs[0], darkmul.inputs['B'])
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 2.5
    noise.inputs['Detail'].default_value = 8
    grain = nt.nodes.new('ShaderNodeMix')
    grain.data_type = 'RGBA'
    grain.blend_type = 'MULTIPLY'
    grain.inputs['Factor'].default_value = .3
    nt.links.new(darkmul.outputs['Result'], grain.inputs['A'])
    nt.links.new(noise.outputs['Color'], grain.inputs['B'])
    nt.links.new(grain.outputs['Result'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .88
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .2
    nt.links.new(noise.outputs['Fac'], bump.inputs['Height'])
    ntex = nt.nodes.new('ShaderNodeTexImage')
    ntex.image = relief
    ntex.image.colorspace_settings.name = 'Non-Color'
    nmap = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(ntex.outputs['Color'], nmap.inputs['Color'])
    nt.links.new(nmap.outputs['Normal'], bump.inputs['Normal'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Emission Color'].default_value = (.5, .12, 1.0, 1)
    glow = nt.nodes.new('ShaderNodeMath')
    glow.operation = 'MULTIPLY'
    glow.inputs[1].default_value = 6.0
    nt.links.new(sep.outputs['Blue'], glow.inputs[0])
    nt.links.new(glow.outputs[0], bsdf.inputs['Emission Strength'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def plain_material(name, colour, rough=.95):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = colour
    bsdf.inputs['Roughness'].default_value = rough
    return mat


def black_material():
    mat = bpy.data.materials.new('shape')
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0, 0, 0, 1)
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return mat


def render(source, folder, only=None, prefix='standing', clip=None, reach=1.1):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=source)
    rig = bpy.data.objects['guardian_rig']
    body = bpy.data.objects['guardian_body']
    scale = rig.matrix_world.to_scale().x
    scene = bpy.context.scene
    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    if hasattr(scene, 'eevee'):
        for key, value in (('taa_render_samples', 48), ('use_shadows', True), ('use_raytracing', True)):
            if hasattr(scene.eevee, key):
                setattr(scene.eevee, key, value)
    world = bpy.data.worlds.new('night')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    scene.world = world
    stone = stone_material()
    body.data.materials.clear()
    body.data.materials.append(stone)
    bpy.ops.mesh.primitive_plane_add(size=120, location=(0, 0, 0))
    ground = bpy.context.active_object
    ground.data.materials.append(plain_material('ground', (.03, .035, .05, 1), .7))

    def light(kind, name, location, energy, colour, size=1.0):
        data = bpy.data.lights.new(name, kind)
        data.energy = energy
        data.color = colour
        if kind == 'SUN':
            data.angle = math.radians(3)
        else:
            data.shadow_soft_size = size
        obj = bpy.data.objects.new(name, data)
        obj.location = location
        scene.collection.objects.link(obj)
        return obj

    lights = []
    moon = light('SUN', 'moon', (0, 0, 0), 3.2, (.74, .82, 1.0))
    moon.rotation_euler = (math.radians(38), 0, math.radians(-28))
    fill = light('AREA', 'fill', (-18, -6, 6), 2600, (.20, .28, .62))
    fill.rotation_euler = Vector((18, 6, -1)).to_track_quat('-Z', 'Y').to_euler()
    fill.data.size = 14
    rim = light('AREA', 'rim', (10, 14, 1.5), 9000, (1.0, .55, .28))
    rim.rotation_euler = Vector((-10, -14, 4)).to_track_quat('-Z', 'Y').to_euler()
    rim.data.size = 8
    lights = [moon, fill, rim]
    cam_data = bpy.data.cameras.new('cam')
    camera = bpy.data.objects.new('cam', cam_data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    shape = black_material()

    def look(at, frm, lens=37):
        camera.location = frm
        camera.rotation_euler = (Vector(at) - Vector(frm)).to_track_quat('-Z', 'Y').to_euler()
        cam_data.lens = lens

    pose = rig.pose.bones

    def rest():
        if rig.animation_data:
            rig.animation_data.action = None
        for pb in pose:
            pb.matrix_basis = Matrix.Identity(4)
        bpy.context.view_layer.update()
        if clip:                        # start from the body's own stance, kept as plain pose (no action)
            set_kneel(rig, clip)
            basis = {pb.name: pb.matrix_basis.copy() for pb in pose}
            rig.animation_data.action = None
            for pb in pose:
                pb.matrix_basis = basis[pb.name]
            bpy.context.view_layer.update()

    def ground_feet(on=None):
        graph = bpy.context.evaluated_depsgraph_get()
        m = body.evaluated_get(graph).to_mesh()
        piece = body.data.attributes.get('_PIECE')
        if on and piece is not None:
            low = min((body.matrix_world @ m.vertices[i].co).z for i, a in enumerate(piece.data) if round(a.value) == INDEX[on])
        else:
            low = min((body.matrix_world @ v.co).z for v in m.vertices)
        body.evaluated_get(graph).to_mesh_clear()
        hip = pose[M + 'Hips']
        hip.matrix = Matrix.Translation((0, 0, -low / scale)) @ hip.matrix
        bpy.context.view_layer.update()

    def feet_report(name):
        graph = bpy.context.evaluated_depsgraph_get()
        m = body.evaluated_get(graph).to_mesh()
        piece = body.data.attributes.get('_PIECE')
        if piece is not None and len(m.vertices) == len(body.data.vertices):
            for foot in ('foot_l', 'foot_r'):
                zs = sorted((body.matrix_world @ m.vertices[i].co).z for i, a in enumerate(piece.data) if round(a.value) == INDEX[foot])
                if zs:
                    # a flat sole: its lowest 8 % of points lie within a few cm of the floor
                    sole = zs[:max(1, len(zs) // 12)]
                    say(f'{name} {foot}: lowest {zs[0]:.3f} m, sole spread {sole[-1] - sole[0]:.3f} m')
        body.evaluated_get(graph).to_mesh_clear()

    def shoot(name, extra=(), lit_only=False):
        # lit
        scene.view_settings.view_transform = 'AgX'
        scene.view_settings.look = 'AgX - Medium High Contrast'
        bg.inputs['Color'].default_value = (*SKY, 1)
        bg.inputs['Strength'].default_value = 1.0
        ground.hide_render = False
        for l in lights:
            l.hide_render = False
        scene.view_layers[0].material_override = None
        scene.render.filepath = f'{folder}/{prefix}-{name}-lit.png'
        bpy.ops.render.render(write_still=True)
        print('WROTE', scene.render.filepath, flush=True)
        if name == 'kneel' or lit_only:
            return
        scene.view_settings.view_transform = 'Standard'
        scene.view_settings.look = 'None'
        bg.inputs['Color'].default_value = (.82, .82, .80, 1)
        ground.hide_render = True
        for l in list(lights) + list(extra):
            l.hide_render = True
        scene.view_layers[0].material_override = shape
        scene.render.filepath = f'{folder}/{prefix}-{name}-shape.png'
        bpy.ops.render.render(write_still=True)
        print('WROTE', scene.render.filepath, flush=True)
        for l in extra:
            l.hide_render = False

    front = (-11.5 * scale, -18.5 * scale, 2.0)
    want = lambda n: only is None or n in only

    if want('stand'):
        rest()
        for side, sgn in () if clip else (('Left', 1), ('Right', -1)):
            aim(pose[M + side + 'Arm'], (sgn * .62, -.04, -1))
            aim(pose[M + side + 'ForeArm'], (sgn * .4, -.3, -1))
            aim(pose[M + side + 'Hand'], (sgn * .25, -.2, -1))
        ground_feet()
        look((0, 0, 5.0 * scale), front)
        shoot('stand')

    if want('walk'):
        rest()
        flat = pose[M + 'LeftFoot'].matrix.to_3x3()
        twist(pose[M + 'Hips'], 8)
        # the left foot carries the weight, its sole flat on the floor; the right lifts off its toes behind
        aim(pose[M + 'LeftUpLeg'], (.1, -.42, -1))
        aim(pose[M + 'LeftLeg'], (.06, -.02, -1))
        lf = pose[M + 'LeftFoot']
        lf.matrix = Matrix.Translation(lf.head) @ (Matrix.Rotation(math.radians(8), 3, 'Z') @ flat).to_4x4()
        bpy.context.view_layer.update()
        aim(pose[M + 'RightUpLeg'], (-.1, .3, -1))
        aim(pose[M + 'RightLeg'], (-.06, 1.15, -1))
        aim(pose[M + 'RightFoot'], (0, -.25, -1))
        twist(pose[M + 'Spine1'], -10)
        aim(pose[M + 'Spine2'], (0, -.18, 1))
        aim(pose[M + 'Head'], (0, -.05, 1))
        aim(pose[M + 'RightArm'], (-.3, -.5, -1))
        aim(pose[M + 'RightForeArm'], (-.15, -.95, -.7))
        aim(pose[M + 'RightHand'], (-.1, -1, -.6))
        aim(pose[M + 'LeftArm'], (.32, .45, -1))
        aim(pose[M + 'LeftForeArm'], (.2, .3, -1))
        aim(pose[M + 'LeftHand'], (.2, .25, -1))
        ground_feet('foot_l')
        feet_report('walk')
        look((0, 0, 4.9 * scale), front)
        shoot('walk')

    if want('throw'):
        rest()
        twist(pose[M + 'Hips'], -18)
        aim(pose[M + 'RightUpLeg'], (-.4, .45, -1))
        aim(pose[M + 'RightLeg'], (-.3, .25, -1))
        aim(pose[M + 'RightFoot'], (-.3, -1, -.35))
        aim(pose[M + 'LeftUpLeg'], (.3, -.7, -1))
        aim(pose[M + 'LeftLeg'], (.2, -.1, -1))
        aim(pose[M + 'LeftFoot'], (.1, -1, -.3))
        twist(pose[M + 'Spine'], -10)
        twist(pose[M + 'Spine1'], -14)
        aim(pose[M + 'Spine1'], (0, .25, 1))
        twist(pose[M + 'Spine2'], -10)
        aim(pose[M + 'Head'], (.1, -.25, 1))
        aim(pose[M + 'RightArm'], (-.55, .45, .75))
        aim(pose[M + 'RightForeArm'], (.25, .75, .65))
        aim(pose[M + 'RightHand'], (.2, .8, .5))
        aim(pose[M + 'LeftArm'], (.45, -.9, .05))
        aim(pose[M + 'LeftForeArm'], (.2, -1, .2))
        aim(pose[M + 'LeftHand'], (.15, -1, .1))
        ground_feet()
        hand = pose[M + 'RightHand']
        bpy.ops.mesh.primitive_cube_add(size=2.0 * scale)
        block = bpy.context.active_object
        block.data.materials.append(plain_material('block', (.40, .38, .35, 1)))
        bev = block.modifiers.new('b', 'BEVEL')
        bev.width, bev.segments = .14, 2
        block.location = rig.matrix_world @ hand.matrix @ Vector((0, reach, 0))
        block.rotation_euler = (.3, .5, .2)
        look((-.5, 0, 5.6 * scale), (-12.5 * scale, -19 * scale, 2.0))
        shoot('throw')
        # the throwing shoulder from behind and above: the gap a raised arm opens under its plate
        sh = rig.matrix_world @ pose[M + 'RightArm'].head
        look(sh + Vector((0, 0, -.8)), sh + Vector((-7.5, 8.5, 1.0)), 34)
        shoot('throwback', lit_only=True)
        look(sh, sh + Vector((-10.5, -4.0, -1.0)), 40)
        shoot('throwside', lit_only=True)
        bpy.data.objects.remove(block)

    if want('look'):
        rest()
        twist(pose[M + 'Neck'], 12)
        twist(pose[M + 'Head'], 28)
        ground_feet()
        head = rig.matrix_world @ pose[M + 'Head'].head
        look(head + Vector((0, 0, .3)), head + Vector((-4.5, -9.5, -1.6)), 50)
        shoot('look', lit_only=True)

    if want('armless'):
        rest()
        aim(pose[M + 'RightArm'], (-.38, -.05, -1))
        aim(pose[M + 'RightForeArm'], (-.2, -.45, -1))
        aim(pose[M + 'RightHand'], (-.2, -.4, -1))
        aim(pose[M + 'Head'], (.22, -.12, 1))
        ground_feet()
        lost = {INDEX['arm_l'], INDEX['forearm_l'], INDEX['hand_l']}

        def cut(keep):
            bm = bmesh.new()
            bm.from_mesh(body.data)
            col = bm.loops.layers.float_color.get('Color') or bm.loops.layers.color.get('Color')
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if round(f.loops[0][col][3] * 32) not in keep], context='FACES')
            m = body.data.copy()
            bm.to_mesh(m)
            bm.free()
            return m
        rocks = []
        for k, where, turn in ((INDEX['arm_l'], (3.6, -2.4), (1.5, .3, .6)), (INDEX['forearm_l'], (5.6, -.6), (1.4, -.2, 2.2)),
                               (INDEX['hand_l'], (5.0, -4.2), (.4, 2.6, 1.0))):
            m = cut({k})
            m.vertices.foreach_set
            obj = bpy.data.objects.new(f'rock{k}', m)
            scene.collection.objects.link(obj)
            # carry the piece out of the pose: its rest points in the bone's frame
            bpy.context.view_layer.update()
            centre = sum((v.co for v in m.vertices), Vector()) / len(m.vertices)
            for v in m.vertices:
                v.co = (v.co - centre) * scale
            obj.rotation_euler = turn
            obj.location = (where[0], where[1], 0)
            bpy.context.view_layer.update()
            low = min((obj.matrix_world @ v.co).z for v in m.vertices)
            obj.location.z = -low - .1
            rocks.append(obj)
        full = body.data
        body.data = cut(set(range(len(PIECES))) - lost)
        shoulder = rig.matrix_world @ pose[M + 'LeftArm'].head
        wound = light('POINT', 'wound', shoulder + Vector((.7, -.6, -.3)), 700, (.55, .2, 1.0), .4)
        look((1.6, -1.0, 4.6 * scale), (13.5 * scale, -19.5 * scale, 2.2))
        shoot('armless', extra=[wound])
        body.data = full
        for o in rocks:
            bpy.data.objects.remove(o)
        bpy.data.objects.remove(wound)

    if want('kneel'):
        set_kneel(rig)
        look((0, 0, 4.0 * scale), (-11 * scale, -17 * scale, 1.8))
        shoot('kneel')

    if prefix == 'standing':
        sheet(folder)


def sheet(folder):
    import numpy as np
    names = ['stand', 'walk', 'throw', 'armless']
    rows = []
    for kind in ('shape', 'lit'):
        row = []
        for n in names:
            path = f'{folder}/standing-{n}-{kind}.png'
            try:
                im = bpy.data.images.load(path, check_existing=False)
            except RuntimeError:
                row.append(np.zeros((360, 640, 4), np.float32))
                continue
            w, h = im.size
            a = np.array(im.pixels[:], np.float32).reshape(h, w, 4)
            a = a.reshape(h // 2, 2, w // 2, 2, 4).mean(axis=(1, 3))
            row.append(a)
            bpy.data.images.remove(im)
        rows.append(np.concatenate(row, axis=1))
    # rows are bottom-up in Blender's pixel order: put the silhouettes on top
    full = np.concatenate([rows[1], rows[0]], axis=0)
    h, w = full.shape[:2]
    out = bpy.data.images.new('sheet', w, h, alpha=True)
    out.pixels = full.ravel()
    out.filepath_raw = f'{folder}/standing-sheet.png'
    out.file_format = 'PNG'
    out.save()
    print('WROTE sheet', w, h, flush=True)


# ================================================================ the colossus: a whole Tripo statue, cut and baked
# The colossus source is one untextured mesh standing in its own stance (no UVs, no material). It is brought into the
# rig's space, the rig is posed into its stance (clip `Stand`), the high mesh is cut there into the contract's pieces
# along its own creases, each piece is made light and capped, and normal and occlusion maps are baked from the high
# mesh to the light one. Rules: tools/guardian_pieces.colossus.json (see COLOSSUS_KEYS below).
RIG_TALL = 10.0             # metres in the rig's own space; the rig node is scaled by SCALE, so the body stands 9.0 m


def colossus_rules(path):
    import json
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def colossus_source(path, rules):
    """The statue in the rig's space: turned to face -Y (Blender), feet on the ground, RIG_TALL high."""
    known = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path, merge_vertices=True)
    meshes = [o for o in bpy.data.objects if o not in known and o.type == 'MESH']
    for o in [o for o in bpy.data.objects if o not in known and o.type != 'MESH']:
        bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    high = bpy.context.view_layer.objects.active
    high.name = 'high'
    for o in list(high.children):
        o.parent = None
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = high.data
    me.transform(Matrix.Rotation(math.radians(rules.get('turn', 0)), 4, 'Z'))
    zs = [v.co.z for v in me.vertices]
    s = rules.get('tall', RIG_TALL) / (max(zs) - min(zs))
    xs, ys = [v.co.x for v in me.vertices], [v.co.y for v in me.vertices]
    shift = Vector(rules.get('shift', (0, 0)) + [0])[:3] if False else Vector((*rules.get('shift', (0, 0)), 0))
    centre = Vector(((max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, min(zs)))
    me.transform(Matrix.Translation(shift) @ Matrix.Scale(s, 4) @ Matrix.Translation(-centre))
    me.update()
    for p in me.polygons:
        p.use_smooth = True
    say('source', len(me.polygons), 'faces, scale', round(s, 3))
    return high


def grey_scene(size_x, size_y):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.render.resolution_x, scene.render.resolution_y = size_x, size_y
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'SINGLE'
    scene.display.shading.single_color = (.62, .62, .62)
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = 'WORLD'
    scene.render.film_transparent = False
    world = bpy.data.worlds.new('grey')
    scene.world = world
    world.color = (.16, .16, .17)
    scene.display.shading.background_type = 'WORLD' if hasattr(scene.display.shading, 'background_type') else None
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    return scene, cam


SIDES = (('front', (0, -1, 0)), ('left', (1, 0, 0)), ('back', (0, 1, 0)), ('right', (-1, 0, 0)))


def ortho(cam, side, height=RIG_TALL * 1.08, centre_z=RIG_TALL / 2):
    d = Vector(side)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = height
    cam.location = Vector((0, 0, centre_z)) + d * 40
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    cam.data.clip_end = 200


def paste_sheet(paths, cols, out, cell=None):
    """A sheet of PNGs (rows of `cols`), each cell resized to `cell` (w, h)."""
    import numpy as np
    cells = []
    for path in paths:
        im = bpy.data.images.load(path, check_existing=False)
        w, h = im.size
        a = np.array(im.pixels[:], np.float32).reshape(h, w, 4)
        bpy.data.images.remove(im)
        if cell and (w, h) != tuple(cell):
            cw, ch = cell
            ys = (np.arange(ch) * h / ch).astype(int)
            xs = (np.arange(cw) * w / cw).astype(int)
            a = a[ys][:, xs]
        cells.append(a)
    rows = [np.concatenate(cells[i:i + cols], axis=1) for i in range(0, len(cells), cols)]
    full = np.concatenate(rows[::-1], axis=0)   # Blender rows go bottom-up
    h, w = full.shape[:2]
    img = bpy.data.images.new('sheet', w, h, alpha=True)
    img.pixels = full.ravel()
    img.filepath_raw = out
    img.file_format = 'PNG'
    img.save()
    say('WROTE', out, w, h)


def colossus_raw(source, folder, rules_path):
    """The source as it comes, flat grey from four sides (front, left, back, right)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rules = colossus_rules(rules_path)
    colossus_source(source, rules)
    scene, cam = grey_scene(1024, 1024)
    paths = []
    for name, d in SIDES:
        ortho(cam, d)
        scene.render.filepath = f'{folder}/colossus-raw-{name}.png'
        bpy.ops.render.render(write_still=True)
        paths.append(scene.render.filepath)
    paste_sheet(paths, 4, f'{folder}/colossus-raw-sheet.png')


def mirrored(rules):
    """Rules written for the left side (x > 0, names _l / Left) gain their right twins (x < 0)."""
    def flip_name(n):
        return n.replace('Left', 'Right') if 'Left' in n else (n[:-2] + '_r' if n.endswith('_l') else n)
    aim = list(rules['aim'])
    for bone, at in rules['aim']:
        if bone.startswith('Left'):
            aim.append([flip_name(bone), [-at[0], at[1], at[2]]])
    joints = dict(rules['joints'])
    for name, (at, r, piece) in rules['joints'].items():
        if name.endswith('_l'):
            joints[flip_name(name)] = [[-at[0], at[1], at[2]], r, flip_name(piece)]
    cut = []
    for spec in rules['cut']:
        cut.append(spec)
        if spec.get('mirror'):
            twin = {'piece': flip_name(spec['piece']),
                    'segs': [[[-a[0], a[1], a[2]], [-b[0], b[1], b[2]], r] for a, b, r in spec['segs']],
                    'where': dict(spec.get('where', {}))}
            if 'x' in twin['where']:
                lo, hi = twin['where']['x']
                twin['where']['x'] = [-hi, -lo]
            cut.append(twin)
    out = dict(rules)
    out.update(aim=aim, joints=joints, cut=cut)
    return out


def stand_pose(rig, rules):
    """Pose the rig into the source's stance (each bone aimed at its joint in the source) and keep it as `Stand`."""
    pose = rig.pose.bones
    for pb in pose:
        pb.matrix_basis = Matrix.Identity(4)
    if rig.animation_data:
        rig.animation_data.action = None
    bpy.context.view_layer.update()
    for bone, at in rules['aim']:
        pb = pose[M + bone]
        aim(pb, Vector(at) - pb.head)
    action = bpy.data.actions.new('Stand')
    action.use_fake_user = True
    rig.animation_data_create()
    rig.animation_data.action = action
    for pb in pose:
        pb.rotation_mode = 'QUATERNION'
        pb.keyframe_insert('rotation_quaternion', frame=1)
        pb.keyframe_insert('location', frame=1)
    bpy.context.view_layer.update()
    for bone, at in rules['aim']:
        pb = pose[M + bone]
        miss = (Vector(at) - pb.head).length - pb.length
        say(f'fit {bone:13s} head {tuple(round(c, 2) for c in pb.head)} tail {tuple(round(c, 2) for c in pb.tail)}'
            f' joint {tuple(at)} short by {miss:+.2f} m')
    return action


KNEEL_KEYS = ('Hips', 'Head', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot',
              'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand')


def kneel_marks(rig):
    """Where the joints are in the clip Kneel (the still statue's pose), in the file's space (the rig's scale in)."""
    set_kneel(rig)
    k = rig.scale.x
    marks = {b: (rig.pose.bones[M + b].head * k, rig.pose.bones[M + b].matrix.to_3x3().normalized()) for b in KNEEL_KEYS}
    rig.animation_data.action = None
    return marks


def widen_rig(rig, rules):
    """Fit the rig's REST to the colossus: each arm and leg bone as long as from its joint to the next in the statue
    (`aim`), the hips' leg joints moved to the statue's hip balls (`joints` hip_*). Directions and rolls are kept, so
    the clips' turns still mean the same; whatever hangs below a changed joint moves with it."""
    at = {b: Vector(p) for b, p in rules['aim']}
    hip = {s: Vector(rules['joints']['hip_' + s[0].lower()][0]) for s in ('Left', 'Right')}
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    eb = rig.data.edit_bones

    def carry(bone, d):
        for c in bone.children_recursive:
            c.head += d
            c.tail += d
    report = []
    for side in ('Left', 'Right'):
        chains = (((side + 'Shoulder', None, side + 'Shoulder'), (side + 'Arm', side + 'Shoulder', side + 'Arm'),
                   (side + 'ForeArm', side + 'Arm', side + 'ForeArm')),
                  ((side + 'UpLeg', 'hip', side + 'UpLeg'), (side + 'Leg', side + 'UpLeg', side + 'Leg')))
        for chain in chains:
            for bone, frm, to in chain:
                b = eb[M + bone]
                h0, t0 = b.head.copy(), b.tail.copy()
                if frm == 'hip':
                    start = hip[side]
                elif frm is None:
                    start = h0
                else:
                    start = at[frm]
                d = (t0 - h0).normalized()
                length = (at[to] - start).length
                if frm == 'hip':
                    b.head = start
                b.tail = b.head + d * length
                carry(b, b.tail - t0)
                report.append(f'{bone} head {tuple(round(c, 2) for c in h0)} -> {tuple(round(c, 2) for c in b.head)},'
                              f' length {(t0 - h0).length:.2f} -> {length:.2f}')
    bpy.ops.object.mode_set(mode='OBJECT')
    for line in report:
        say('widen', line)
    return report


def refit_kneel(rig, marks, scale):
    """Kneel again on the widened rest: the old clip's turns, then the hips moved so both knees can be reached, each
    thigh aimed at its old knee and shin at its old ankle, each arm bent (two bones, in the old elbow's plane) to put
    its wrist where it was, hands and feet turned as they were. Targets are in the file's space; the rig is scaled
    by `scale` in the file."""
    old = bpy.data.actions['Kneel']
    frame = int(old.frame_range[0])
    set_kneel(rig)
    basis = {pb.name: pb.matrix_basis.copy() for pb in rig.pose.bones}
    rig.animation_data.action = None
    pose = rig.pose.bones
    for pb in pose:
        pb.matrix_basis = basis[pb.name]
    bpy.context.view_layer.update()
    T = {b: (p / scale, r) for b, (p, r) in marks.items()}
    hips = pose[M + 'Hips']
    hips.matrix = Matrix.Translation(T['Hips'][0] - hips.head) @ hips.matrix
    bpy.context.view_layer.update()
    J0 = {s: pose[M + s + 'UpLeg'].head.copy() for s in ('Left', 'Right')}
    L = {s: pose[M + s + 'UpLeg'].length for s in ('Left', 'Right')}

    def cost(d):
        return sum(((T[s + 'Leg'][0] - (J0[s] + d)).length - L[s]) ** 2 for s in J0) + .02 * d.length_squared
    d, step = Vector(), .3
    while step > 1e-4:
        best = cost(d)
        moved = False
        for axis in range(3):
            for sgn in (1, -1):
                e = d.copy()
                e[axis] += sgn * step
                if cost(e) < best:
                    d, best, moved = e, cost(e), True
        if not moved:
            step /= 2
    hips.matrix = Matrix.Translation(d) @ hips.matrix
    bpy.context.view_layer.update()

    def turn_to(pb, rot):
        pb.matrix = Matrix.Translation(pb.head) @ rot.to_4x4()
        bpy.context.view_layer.update()
    for s in ('Left', 'Right'):
        aim(pose[M + s + 'UpLeg'], T[s + 'Leg'][0] - pose[M + s + 'UpLeg'].head)
        aim(pose[M + s + 'Leg'], T[s + 'Foot'][0] - pose[M + s + 'Leg'].head)
        turn_to(pose[M + s + 'Foot'], T[s + 'Foot'][1])
        arm, fore = pose[M + s + 'Arm'], pose[M + s + 'ForeArm']
        H, E = T[s + 'Hand'][0], T[s + 'ForeArm'][0]
        l1, l2 = arm.length, fore.length
        # the wider collarbone may leave the wrist out of reach: turn it toward the wrist only as far as needed
        sh = pose[M + s + 'Shoulder']
        base = sh.matrix.copy()
        start_dir = (sh.tail - sh.head).normalized()
        want = (H - sh.head).normalized()
        lo, hi = 0., 1.
        if (H - arm.head).length > l1 + l2 - .02:
            for _ in range(20):
                t = (lo + hi) / 2
                sh.matrix = base
                bpy.context.view_layer.update()
                aim(sh, start_dir.lerp(want, t))
                if (H - arm.head).length > l1 + l2 - .02:
                    lo = t
                else:
                    hi = t
            sh.matrix = base
            bpy.context.view_layer.update()
            aim(sh, start_dir.lerp(want, hi))
            say(f'kneel: {s} collarbone turned {math.degrees(start_dir.angle((sh.tail - sh.head).normalized())):.1f} deg to reach the wrist')
        S = arm.head.copy()
        dist = max(abs(l1 - l2) + 1e-3, min(l1 + l2 - 1e-3, (H - S).length))
        u = (H - S).normalized()
        w = (E - S) - u * (E - S).dot(u)
        w = w.normalized() if w.length > 1e-6 else Vector((0, -1, 0))
        a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
        elbow = S + u * a + w * math.sqrt(max(0., l1 * l1 - a * a))
        aim(arm, elbow - S)
        aim(fore, H - fore.head)
        turn_to(pose[M + s + 'Hand'], T[s + 'Hand'][1])
    errors = {b: round((pose[M + b].head - T[b][0]).length * scale, 3) for b in KNEEL_KEYS}
    say('kneel refit, hips moved', tuple(round(c * scale, 3) for c in d), 'm; joint misses in metres', errors)
    bpy.data.actions.remove(old)
    action = bpy.data.actions.new('Kneel')
    action.use_fake_user = True
    rig.animation_data_create()
    rig.animation_data.action = action
    for pb in pose:
        pb.rotation_mode = 'QUATERNION'
        for path in ('location', 'rotation_quaternion', 'scale'):
            pb.keyframe_insert(path, frame=frame)
    rig.animation_data.action = None
    return errors


def colossus_labels(high, rules, start=None, small=None):
    """A piece for every face of the high mesh: nearest piece segment (less its radius, plus a fine for leaving the
    piece's box), then a few rounds that move the borders onto the source's own creases (a border on a concave
    crease costs little), then loose bits joined to their neighbours."""
    import numpy as np
    me = high.data
    nf = len(me.polygons)
    cen = np.empty(nf * 3)
    me.polygons.foreach_get('center', cen)
    cen = cen.reshape(-1, 3)
    nrm = np.empty(nf * 3)
    me.polygons.foreach_get('normal', nrm)
    nrm = nrm.reshape(-1, 3)
    area = np.empty(nf)
    me.polygons.foreach_get('area', area)
    names = [n for n, _ in PIECES]
    D = np.full((nf, len(names)), 1e3)
    for spec in rules['cut']:
        k = INDEX[spec['piece']]
        d = np.full(nf, 1e3)
        for a, b, r in spec['segs']:
            a, b = np.array(a), np.array(b)
            ab = b - a
            t = np.clip(((cen - a) @ ab) / (ab @ ab), 0, 1)
            d = np.minimum(d, np.linalg.norm(cen - (a + t[:, None] * ab), axis=1) - r)
        for axis, (lo, hi) in spec.get('where', {}).items():
            c = cen[:, 'xyz'.index(axis)]
            d = d + 6 * (np.maximum(0, lo - c) + np.maximum(0, c - hi))
        D[:, k] = np.minimum(D[:, k], d)
    label = D.argmin(axis=1) if start is None else np.array(start)
    # neighbours across each edge
    loops = np.empty(len(me.loops), np.int64)
    me.loops.foreach_get('edge_index', loops)
    tri_edges = loops.reshape(nf, 3)
    ne = len(me.edges)
    first = np.full(ne, -1)
    second = np.full(ne, -1)
    for f in range(nf):
        for e in tri_edges[f]:
            if first[e] < 0:
                first[e] = f
            else:
                second[e] = f
    ev = np.empty(ne * 2, np.int64)
    me.edges.foreach_get('vertices', ev)
    ev = ev.reshape(-1, 2)
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    length = np.linalg.norm(co[ev[:, 0]] - co[ev[:, 1]], axis=1)
    ok = second >= 0
    f0, f1 = np.where(ok, first, 0), np.where(ok, second, 0)
    cosang = np.clip((nrm[f0] * nrm[f1]).sum(1), -1, 1)
    angle = np.arccos(cosang)
    concave = ((cen[f1] - cen[f0]) * nrm[f0]).sum(1) > 0
    w = np.where(concave, np.exp(-angle / .22), .55 + .45 * np.exp(-angle / .4)) * length
    w = np.where(ok, w, 0)
    nb = np.where(first[tri_edges] == np.arange(nf)[:, None], second[tri_edges], first[tri_edges])
    nb = np.where(nb < 0, np.arange(nf)[:, None], nb)
    wf = w[tri_edges]
    beta = rules.get('beta', .08)
    rng_ = np.random.default_rng(3)
    for it in range(40):
        cand = np.concatenate([label[:, None], label[nb]], axis=1)          # (nf, 4)
        data = np.take_along_axis(D, cand, axis=1) * area[:, None]
        border = (cand[:, :, None] != label[nb][:, None, :]) * wf[:, None, :]
        cost = data + beta * border.sum(2)
        best = cand[np.arange(nf), cost.argmin(1)]
        move = (best != label) & (rng_.random(nf) < .5)
        label = np.where(move, best, label)
        if it % 10 == 9:
            say('crease round', it + 1, 'moved', int(move.sum()))
    # loose bits: every connected run of one piece under min_island faces joins the piece it borders most
    small = rules.get('min_island', 600) if small is None else small
    for _ in range(3):
        seen = np.zeros(nf, bool)
        changed = 0
        for f in range(nf):
            if seen[f]:
                continue
            island, stack, border = [f], [f], Counter()
            seen[f] = True
            L = label[f]
            while stack:
                g = stack.pop()
                for h in nb[g]:
                    if label[h] == L:
                        if not seen[h]:
                            seen[h] = True
                            stack.append(h)
                            island.append(h)
                    else:
                        border[label[h]] += 1
            if len(island) < small and border:
                label[island] = border.most_common(1)[0][0]
                changed += 1
        if not changed:
            break
    say('faces per piece', {names[k]: int(c) for k, c in zip(*np.unique(label, return_counts=True))})
    return label


PALETTE = [(.9, .3, .3), (.3, .8, .3), (.3, .4, .9), (.9, .8, .2), (.8, .3, .9), (.2, .8, .8), (.95, .55, .2),
           (.55, .25, .1), (.1, .5, .2), (.6, .6, 1.0), (1.0, .7, .7), (.4, .9, .5), (.2, .2, .6)]


def colossus_cutview(source, rig_path, folder, rules_path):
    """The cut, each piece its own colour, from four sides; the rig's bones in Stand as thin red sticks."""
    import numpy as np
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rules = mirrored(colossus_rules(rules_path))
    rig = load_rig(rig_path)
    stand_pose(rig, rules)
    high = colossus_source(source, rules)
    label = colossus_labels(high, rules)
    me = high.data
    col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    import colorsys
    cols = np.array([colorsys.hsv_to_rgb((k * .381) % 1, .75 if k % 2 else .5, .95 if k % 3 else .7) + (1,)
                     for k in range(len(PIECES))], np.float32)
    col.data.foreach_set('color', np.repeat(cols[label], 3, axis=0).ravel())
    for pb in rig.pose.bones:
        if pb.name.split(':')[-1] in {'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'} or \
                any(pb.name.endswith(s + k) for s in ('Left', 'Right') for k in ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot')):
            a, b = pb.head, pb.tail
            bpy.ops.mesh.primitive_cylinder_add(radius=.07, depth=(b - a).length, location=(a + b) / 2)
            stick = bpy.context.active_object
            stick.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler()
            stick.color = (1, 0, 0, 1)
            stick.hide_render = True
    rig.hide_render = True
    scene, cam = grey_scene(1024, 1024)
    scene.display.shading.color_type = 'VERTEX'
    paths = []
    for name, d in SIDES:
        ortho(cam, d)
        scene.render.filepath = f'{folder}/colossus-cut-{name}.png'
        bpy.ops.render.render(write_still=True)
        paths.append(scene.render.filepath)
    paste_sheet(paths, 4, f'{folder}/colossus-cut-sheet.png')


def load_rig(rig_path):
    known = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=rig_path)
    for o in [o for o in bpy.data.objects if o not in known and o.name != 'guardian_rig']:
        bpy.data.objects.remove(o)
    rig = bpy.data.objects['guardian_rig']
    rig.scale = (1, 1, 1)
    rig.location = (0, 0, 0)
    bpy.context.view_layer.update()
    return rig


def boundary_loops(tris):
    """Open borders of a triangle list as loops of vertex ids, in the half-edge order of the faces."""
    directed = set()
    for a, b, c in tris:
        directed |= {(a, b), (b, c), (c, a)}
    nxt = defaultdict(list)
    for a, b in directed:
        if (b, a) not in directed:
            nxt[a].append(b)
    loops, broken = [], 0
    while nxt:
        start = next(iter(nxt))
        loop, cur = [start], start
        while True:
            b = nxt[cur].pop()
            if not nxt[cur]:
                del nxt[cur]
            if b == start:
                break
            loop.append(b)
            cur = b
            if cur not in nxt or len(loop) > 5000:
                loop = None
                break
        if loop and len(loop) >= 3:
            loops.append(loop)
        else:
            broken += 1
    return loops, broken


def sunk_cap(pts, loop, rng, normals=None, lip_depth=.035, core_depth=.22, seal=0.0):
    """Close one cut: (seal > 0) a dark wall `seal` deep under the edge, so a closed seam shows a dark notch and no
    light; then a thin lip (it glows, only seen once the stone parts), a dark wall sunk along the surface's own inward
    normal, then a dark floor across; sinking along the normals keeps the floor inside a bent piece.
    Returns the new points, triangles, glow and dark flags per triangle, and the two rings of the glowing band."""
    lp = [pts[k] for k in loop]
    c = sum(lp, Vector()) / len(lp)
    newell = Vector()
    for i in range(len(lp)):
        a, b = lp[i], lp[(i + 1) % len(lp)]
        newell += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    inward = newell.normalized() if newell.length > 1e-9 else Vector((0, 0, -1))
    radius = sum((p - c).length for p in lp) / len(lp)
    depth = max(.06 + seal, min(core_depth, .3 * radius))
    sink = [(-normals[i]).normalized() if normals and normals[i].length > 1e-6 else (c - p).normalized()
            for i, p in zip(range(len(lp)), lp)]
    new, tris, glow, dark = [], [], [], []
    base = len(pts)
    top, lip, core = list(loop), [], []
    if seal > 0:
        top = []
        for p, d in zip(lp, sink):
            top.append(base + len(new))
            new.append(p + d * seal)
    for p, d in zip(lp, sink):
        lip.append(base + len(new))
        new.append(p + d * (seal + lip_depth))
    for p, d in zip(lp, sink):
        core.append(base + len(new))
        new.append(p + d * depth + (c - p) * .1)
    ci = base + len(new)
    new.append(sum((new[k - base] for k in core), Vector()) / len(core) + inward * depth * .5)
    n = len(loop)
    for i in range(n):
        j = (i + 1) % n
        bands = []
        if seal > 0:
            bands += [((loop[j], loop[i], top[i]), 0, 1), ((loop[j], top[i], top[j]), 0, 1)]
        bands += [((top[j], top[i], lip[i]), 1, 0), ((top[j], lip[i], lip[j]), 1, 0),
                  ((lip[j], lip[i], core[i]), 0, 1), ((lip[j], core[i], core[j]), 0, 1),
                  ((core[j], core[i], ci), 0, 1)]
        for tri, g, dk in bands:
            tris.append(tri)
            glow.append(g)
            dark.append(dk)
    return new, tris, glow, dark, top, lip


def coarse_border(me, length):
    """Collapse the short edges of a piece's open borders (the decimation keeps them dense), shortest first."""
    bm = bmesh.new()
    bm.from_mesh(me)
    for _ in range(6):
        short = sorted((e for e in bm.edges if e.is_boundary and e.calc_length() < length), key=lambda e: e.calc_length())
        taken, batch = set(), []
        for e in short:
            a, b = e.verts
            if a in taken or b in taken:
                continue
            # keep it a border: both ends only on this border, and the faces round them would not fold
            if any(len([x for x in v.link_edges if x.is_boundary]) != 2 for v in (a, b)):
                continue
            third = [v for v in e.link_faces[0].verts if v not in (a, b)][0]
            if any(x.is_boundary for x in third.link_edges) or len(a.link_faces) + len(b.link_faces) < 4:
                continue
            taken |= {a, b}
            taken |= {x.other_vert(v) for v in (a, b) for x in v.link_edges}
            batch.append(e)
        if not batch:
            break
        for e in batch:
            if e.is_valid:
                mid = (e.verts[0].co + e.verts[1].co) / 2
                bmesh.ops.pointmerge(bm, verts=list(e.verts), merge_co=mid)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges[:])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(me)
    bm.free()


def mesh_object(name, pts, tris):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in pts], [], [tuple(t) for t in tris])
    me.update()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def colossus_build(source, rig_path, out, rules_path):
    import numpy as np
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rules = mirrored(colossus_rules(rules_path))
    rig = load_rig(rig_path)
    if rules.get('widen', True):
        marks = kneel_marks(rig)
        widen_rig(rig, rules)
        refit_kneel(rig, marks, SCALE)
    stand_pose(rig, rules)
    pose = rig.pose.bones
    unskin = {pb.name: (pb.matrix @ pb.bone.matrix_local.inverted()).inverted() for pb in pose}
    high = colossus_source(source, rules)
    label = colossus_labels(high, rules)
    # The whole statue is made light at once, each face keeping its piece, so two pieces share one border exactly;
    # then the borders are settled again on the light mesh's creases, and the pieces are parted and capped.
    me = high.data
    nf = len(me.polygons)
    lab = me.attributes.new('piece', 'INT', 'FACE')
    lab.data.foreach_set('value', [int(k) for k in label])
    rng = random.Random(7)
    balls = []
    for jname, (at, r, piece) in rules['joints'].items():
        pts, tris_, _, dark = ball(Vector(at), r, rng, 8, 5)
        balls.append((piece, pts, tris_, dark))
    ball_tris = sum(len(b[2]) for b in balls)
    limit = rules.get('triangles', LIMIT)
    body_target = (limit - ball_tris) * .8
    tries = 0
    while True:
        lowobj = high.copy()
        lowobj.data = me.copy()
        bpy.context.scene.collection.objects.link(lowobj)
        m = lowobj.modifiers.new('d', 'DECIMATE')
        m.ratio = body_target / nf
        m.use_collapse_triangulate = True
        with bpy.context.temp_override(object=lowobj, active_object=lowobj):
            bpy.ops.object.modifier_apply(modifier='d')
        lme = lowobj.data
        start = [d.value for d in lme.attributes['piece'].data]
        llabel = colossus_labels(lowobj, rules, start=start, small=rules.get('low_min_island', 12))
        lco = [v.co.copy() for v in lme.vertices]
        ltri = [tuple(p.vertices) for p in lme.polygons]
        lnrm = [v.normal.copy() for v in lme.vertices]
        bpy.data.objects.remove(lowobj)
        # which pieces meet at each light point: a seam between two pieces of one bone never parts, so it gets no light
        around = defaultdict(set)
        for f, t in enumerate(ltri):
            for v in t:
                around[v].add(int(llabel[f]))
        low = {}
        total = ball_tris
        groove = rules.get('groove', .03)
        glow_level = rules.get('glow', .55)
        for k, (name, _) in enumerate(PIECES):
            faces = [ltri[f] for f in range(len(ltri)) if llabel[f] == k]
            if not faces:
                say('the source gives no faces for', name)
                continue
            local = {}
            for t in faces:
                for v in t:
                    local.setdefault(v, len(local))
            lp = [lco[v].copy() for v in local]
            lt = [tuple(local[v] for v in t) for t in faces]
            loops, broken = boundary_loops(lt)
            # a fine groove along the cut: the border sinks a little into its piece
            inv = {i: v for v, i in local.items()}
            for loop in loops:
                for i in loop:
                    lp[i] = lp[i] - lnrm[inv[i]] * groove
            glow, dark = [0] * len(lt), [0] * len(lt)
            shine = {}
            for loop in loops:
                new, ct, cg, cd, top, lip = sunk_cap(lp, loop, rng, [lnrm[inv[i]] for i in loop],
                                                     rules.get('lip', .035), rules.get('core_depth', .22),
                                                     rules.get('seal', 0.0))
                # the light of the lip: none where the other side is the same bone, else dim and broken along the seam
                w = []
                for i in loop:
                    others = around[inv[i]] - {k}
                    parts = any(PIECES[o][1] != PIECES[k][1] for o in others)
                    q = lco[inv[i]]
                    n_ = .5 + .25 * math.sin(q.x * 7.3 + q.y * 5.1 + q.z * 9.4) + .25 * math.sin(q.x * -6.2 + q.y * 8.7 + q.z * 5.9 + 1.3)
                    w.append(glow_level * max(0., min(1., (n_ - .45) / .25)) if parts else 0.)
                for _ in range(2):
                    w = [(w[i - 1] + 2 * w[i] + w[(i + 1) % len(w)]) / 4 for i in range(len(w))]
                base_ = len(lp)
                lp += new
                for ring_, f_ in ((top, .45), (lip, 1.)):
                    for i, v in enumerate(ring_):
                        shine[v] = max(shine.get(v, 0.), w[i] * f_)
                lt += ct
                glow += cg
                dark += cd
            low[name] = (lp, lt, glow, dark, len(loops), broken, shine)
            total += len(lt)
        say('LOW TOTAL', total, 'body target', int(body_target))
        tries += 1
        if .965 * limit <= total <= limit or (tries >= 5 and total <= limit):
            break
        body_target *= (limit - ball_tris) / (total - ball_tris) * .99
    # one light mesh in the Stand pose, its parts tagged
    V, T, G, Dk, P = [], [], [], [], []
    GV = {}
    for name, (lp, lt, glow, dark, nloops, broken, shine) in low.items():
        base = len(V)
        GV.update({base + v: x for v, x in shine.items()})
        V += lp
        P += [INDEX[name]] * len(lp)
        T += [tuple(base + k for k in t) for t in lt]
        G += glow
        Dk += dark
    for piece, pts, tris_, dark in balls:
        base = len(V)
        V += pts
        P += [INDEX[piece]] * len(pts)
        T += [tuple(base + k for k in t) for t in tris_]
        G += [0] * len(tris_)
        Dk += dark
    say('pieces', {n: len(v[1]) for n, v in low.items()}, 'caps', {n: v[4] for n, v in low.items() if v[4]},
        'unclosed', {n: v[5] for n, v in low.items() if v[5]})
    lowobj = mesh_object('guardian_body', V, T)
    lm = lowobj.data
    for other in [m for m in bpy.data.meshes if m.name == 'guardian_body' and m != lm]:
        bpy.data.meshes.remove(other)       # the rig file's old body, left without its object
    lowobj.name = lm.name = 'guardian_body'
    # the source's winding is kept (it faces out); caps follow their border, so a flipped pair means a bad cap
    bm = bmesh.new()
    bm.from_mesh(lm)
    say('low mesh: open edges', sum(1 for e in bm.edges if e.is_boundary), 'non-manifold',
        sum(1 for e in bm.edges if not e.is_manifold and not e.is_boundary),
        'flipped neighbours', sum(1 for e in bm.edges if e.is_manifold and not e.is_contiguous))
    bm.to_mesh(lm)
    bm.free()
    for poly in lm.polygons:
        poly.use_smooth = True
    bpy.ops.object.select_all(action='DESELECT')
    lowobj.select_set(True)
    bpy.context.view_layer.objects.active = lowobj
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(34))
    except Exception as error:
        say('no smooth by angle', error)
    # Only the source's own surface is unwrapped; caps and cores point at a corner kept flat and light.
    made = [bool(G[k] or Dk[k]) for k in range(len(T))]

    def select_body(obj):
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.context.tool_settings.mesh_select_mode = (False, False, True)
        ebm = bmesh.from_edit_mesh(obj.data)
        for v in ebm.verts:
            v.select = False
        for e in ebm.edges:
            e.select = False
        ebm.faces.ensure_lookup_table()
        for f in ebm.faces:
            f.select = False
        for f in ebm.faces:
            if not made[f.index]:
                f.select_set(True)
        bmesh.update_edit_mesh(obj.data)
    # The light stone is too faceted for smart project (it would make thousands of islands): charts come from a
    # smoothed twin of the same topology, then are scaled by the true surface and packed.
    twin = lowobj.copy()
    twin.data = lm.copy()
    bpy.context.scene.collection.objects.link(twin)
    bm = bmesh.new()
    bm.from_mesh(twin.data)
    for _ in range(rules.get('uv_smooth', 30)):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(twin.data)
    bm.free()
    bpy.ops.object.select_all(action='DESELECT')
    twin.select_set(True)
    bpy.context.view_layer.objects.active = twin
    select_body(twin)
    bpy.ops.uv.smart_project(angle_limit=math.radians(rules.get('uv_angle', 66)), island_margin=.002, area_weight=0.0)
    bpy.ops.object.mode_set(mode='OBJECT')
    if not lm.uv_layers:
        lm.uv_layers.new(name='UVMap')
    lm.uv_layers[0].data.foreach_set('uv', [c for d in twin.data.uv_layers[0].data for c in d.uv])
    bpy.data.objects.remove(twin)
    bpy.ops.object.select_all(action='DESELECT')
    lowobj.select_set(True)
    bpy.context.view_layer.objects.active = lowobj
    select_body(lowobj)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=rules.get('uv_margin', .002), shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    FLAT = .99
    uvd = lm.uv_layers[0].data
    for poly in lm.polygons:
        for li in poly.loop_indices:
            if made[poly.index]:
                uvd[li].uv = (FLAT, FLAT)
            else:
                uvd[li].uv = uvd[li].uv * .975
    used = 0.0
    for poly in lm.polygons:
        if not made[poly.index]:
            a, b, c = [uvd[li].uv for li in poly.loop_indices[:3]]
            used += abs((b - a).cross(c - a)) / 2
    say('uv cover', round(used, 3))
    if rules.get('debug'):
        bpy.ops.wm.save_as_mainfile(filepath=str(out).rsplit('.', 1)[0] + '-debug.blend')
    images = {}
    for kind, size in (('normal', rules.get('normal_size', 1024)), ('occlusion', rules.get('occlusion_size', 512))):
        image = bpy.data.images.new('colossus_' + kind, size, size, alpha=False, float_buffer=False)
        image.colorspace_settings.name = 'Non-Color'
        images[kind] = image
    material = bpy.data.materials.new('guardian_stone')
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = .9
    texel = {kind: nodes.new('ShaderNodeTexImage') for kind in images}
    for kind, node in texel.items():
        node.image = images[kind]
    bump = nodes.new('ShaderNodeNormalMap')
    links.new(texel['normal'].outputs['Color'], bump.inputs['Color'])
    links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    links.new(texel['occlusion'].outputs['Color'], shader.inputs['Base Color'])
    lm.materials.append(material)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.world = bpy.data.worlds.new('w')
    scene.world.light_settings.distance = 1.6
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.cage_extrusion = rules.get('cage', .2)
    scene.render.bake.max_ray_distance = rules.get('ray', .6)
    scene.render.bake.margin = 6
    rig.hide_render = True
    # nothing but the high mesh in the light paths: the light one must not shade what it bakes
    for flag in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_volume_scatter', 'visible_shadow'):
        setattr(lowobj, flag, False)
    for kind, bake, samples in (('normal', 'NORMAL', 8), ('occlusion', 'AO', 96)):
        scene.cycles.samples = samples
        nodes.active = texel[kind]
        bpy.ops.object.select_all(action='DESELECT')
        high.select_set(True)
        lowobj.select_set(True)
        bpy.context.view_layer.objects.active = lowobj
        t = time.time()
        bpy.ops.object.bake(type=bake)
        say('baked', kind, round(time.time() - t, 1), 's')
        w, h = images[kind].size
        px = np.array(images[kind].pixels[:], np.float32).reshape(h, w, 4)
        corner = int(.982 * w)
        px[corner:, corner:, :3] = (.5, .5, 1.0) if kind == 'normal' else (.92, .92, .92)
        images[kind].pixels = px.ravel()
        images[kind].pack()
        images[kind].filepath_raw = str(out).rsplit('.', 1)[0] + f'-{kind}.png'
        images[kind].file_format = 'PNG'
        images[kind].save()
        images[kind].filepath_raw = ''          # the glb names the image by its name: colossus_normal, colossus_occlusion
        images[kind].pack()
    bpy.data.objects.remove(high)
    # carry every point by its piece's bone into the rest (bind) pose
    bone_of = [M + PIECES[i][1] for i in range(len(PIECES))]
    for v, i in zip(lm.vertices, P):
        v.co = unskin[bone_of[i]] @ v.co
    lm.update()
    layer = lm.uv_layers[0]
    colour = lm.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for f, poly in enumerate(lm.polygons):
        for li in poly.loop_indices:
            vi = lm.loops[li].vertex_index
            colour.data[li].color = (DARK if Dk[f] else 1, .12, GV.get(vi, 0.) if G[f] else 0., P[vi] / 32)
    lm.color_attributes.active_color_index = 0
    lm.color_attributes.render_color_index = 0
    attr = lm.attributes.new('_PIECE', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', [float(i) for i in P])
    lowobj.parent = rig
    groups = {}
    by_bone = defaultdict(list)
    for k, i in enumerate(P):
        by_bone[bone_of[i]].append(k)
    for name, ids in by_bone.items():
        lowobj.vertex_groups.new(name=name).add(ids, 1.0, 'REPLACE')
    lowobj.modifiers.new('rig', 'ARMATURE').object = rig
    rig.hide_render = False
    rig.scale = (SCALE,) * 3
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_normals=True, export_texcoords=True,
                              export_materials='EXPORT', export_image_format='JPEG', export_jpeg_quality=85,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_attributes=True, export_animations=True, export_animation_mode='ACTIONS',
                              export_skins=True, export_morph=False, export_tangents=False)
    say('TRIANGLES', len(lm.polygons), 'exported', out)
    per = Counter()
    for f, poly in enumerate(lm.polygons):
        per[PIECES[P[poly.vertices[0]]][0]] += 1
    say('PIECE TRIANGLES', dict(per))


def colossus_pictures(source, folder):
    """The cut colossus lit and as outlines (stand from its clip Stand, walk, throw, one arm lost), then the sheet:
    the raw sides above, the lit poses, the outlines."""
    render(source, folder, None, prefix='colossus', clip='Stand', reach=2.0)
    raw = [f'{folder}/colossus-raw-{n}.png' for n, _ in SIDES]
    lit = [f'{folder}/colossus-{n}-lit.png' for n in ('stand', 'walk', 'throw', 'armless')]
    shape = [f'{folder}/colossus-{n}-shape.png' for n in ('stand', 'walk', 'throw', 'armless')]
    import numpy as np
    for path in raw:                    # the square sides into 16:9 cells, centred
        im = bpy.data.images.load(path, check_existing=False)
        w, h = im.size
        a = np.array(im.pixels[:], np.float32).reshape(h, w, 4)
        bpy.data.images.remove(im)
        H = h
        W = H * 16 // 9
        cell = np.zeros((H, W, 4), np.float32)
        cell[:] = a[2, 2]
        cell[:, (W - w) // 2:(W - w) // 2 + w] = a
        out = bpy.data.images.new('cell', W, H, alpha=True)
        out.pixels = cell.ravel()
        out.filepath_raw = path.replace('.png', '-wide.png')
        out.file_format = 'PNG'
        out.save()
        bpy.data.images.remove(out)
    paste_sheet([p.replace('.png', '-wide.png') for p in raw] + lit + shape, 4, f'{folder}/colossus-sheet.png', cell=(640, 360))


def colossus_fit(source, folder, merged=None):
    """The widened fit: walk, throw (and its shoulder from behind and the side), the head turned 40 degrees, in the
    stills' moon, fill and rim; then colossus-fit-sheet.png. With `merged` (the written guardian.glb before Meshopt)
    also the kneel laid over the still copy statue_near, front and side (colossus-kneel-over-*.png)."""
    render(source, folder, {'walk', 'throw', 'look'}, prefix='colossus', clip='Stand', reach=2.0)
    cells = [f'{folder}/colossus-{n}-lit.png' for n in ('walk', 'throw', 'look', 'throwback', 'throwside')]
    if merged:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=merged)
        rig = bpy.data.objects['guardian_rig']
        set_kneel(rig)
        for o in bpy.data.objects:
            if o.type == 'MESH':
                o.hide_render = o.name not in ('guardian_body', 'statue_near')
                o.color = (1.0, .45, .15, 1) if o.name == 'guardian_body' else (.35, .6, 1.0, 1)
        scene, cam = grey_scene(1280, 720)
        scene.display.shading.color_type = 'OBJECT'
        scene.display.shading.show_xray = True
        scene.display.shading.xray_alpha = .55
        for name, d in (('front', (0, -1, 0)), ('side', (1, 0, 0))):
            ortho(cam, d, 17.0, 4.3)
            scene.render.filepath = f'{folder}/colossus-kneel-over-{name}.png'
            bpy.ops.render.render(write_still=True)
            cells.append(scene.render.filepath)
    paste_sheet(cells + [cells[-1]] * (len(cells) % 3 and 3 - len(cells) % 3), 3, f'{folder}/colossus-fit-sheet.png', cell=(960, 540))


def ship(colossus, current, out):
    """guardian.glb: the colossus (rig, body, clips Kneel and Stand, its material and colossus_* images; quantized
    already) and, byte for byte, the world lane's still copies and bowl from the current file. Either file may be
    decoded or Meshopt: a Meshopt view is carried as its compressed bytes, so with both compressed (the ship order of
    the docstring) the copies are not encoded again. The old guardian_legs and guardian_body are left behind."""
    import json
    import struct

    def load(path):
        data = open(path, 'rb').read()
        n = struct.unpack('<I', data[12:16])[0]
        j = json.loads(data[20:20 + n])
        bn = struct.unpack('<I', data[20 + n:24 + n])[0]
        return j, bytearray(data[28 + n:28 + n + bn])
    a, abin = load(colossus)
    b, bbin = load(current)
    keep = ['statue_near', 'statue_near_phone', 'statue_far', 'bowl']
    if any(n['name'] in keep for n in a['nodes']):
        raise SystemExit('the colossus file already has a still copy')
    view_map, acc_map, mesh_map = {}, {}, {}
    MO = 'EXT_meshopt_compression'
    a_buffers = a.get('buffers', [{}])
    fallback = next((k for k, buf in enumerate(a_buffers) if buf.get('extensions', {}).get(MO, {}).get('fallback')), None)

    def view(i):
        nonlocal fallback
        if i not in view_map:
            v = json.loads(json.dumps(b['bufferViews'][i]))
            while len(abin) % 16:
                abin.append(0)
            if MO in v.get('extensions', {}):     # the compressed bytes into the main buffer, the view onto a fallback
                e = v['extensions'][MO]
                if e.get('buffer', 0) != 0:
                    raise SystemExit('a Meshopt view outside the main buffer: not expected')
                abin.extend(bbin[e.get('byteOffset', 0):e.get('byteOffset', 0) + e['byteLength']])
                e['buffer'], e['byteOffset'] = 0, len(abin) - e['byteLength']
                if fallback is None:
                    a_buffers.append({'byteLength': 0, 'extensions': {MO: {'fallback': True}}})
                    fallback = len(a_buffers) - 1
                end = a_buffers[fallback]['byteLength']
                end += -end % 16
                v['buffer'], v['byteOffset'] = fallback, end
                a_buffers[fallback]['byteLength'] = end + v['byteLength']
            else:
                if v.get('buffer', 0) != 0:
                    raise SystemExit('a view outside the main buffer: not expected')
                start = v.get('byteOffset', 0)
                abin.extend(bbin[start:start + v['byteLength']])
                v['byteOffset'] = len(abin) - v['byteLength']
                v['buffer'] = 0
            a['bufferViews'].append(v)
            view_map[i] = len(a['bufferViews']) - 1
        return view_map[i]

    def accessor(i):
        if i not in acc_map:
            x = dict(b['accessors'][i])
            if 'bufferView' in x:
                x['bufferView'] = view(x['bufferView'])
            a['accessors'].append(x)
            acc_map[i] = len(a['accessors']) - 1
        return acc_map[i]

    def mesh(i):
        if i not in mesh_map:
            m = json.loads(json.dumps(b['meshes'][i]))
            for prim in m['primitives']:
                if 'material' in prim:
                    raise SystemExit('a still copy has a material: not expected')
                prim['attributes'] = {k: accessor(v) for k, v in prim['attributes'].items()}
                if 'indices' in prim:
                    prim['indices'] = accessor(prim['indices'])
            a.setdefault('meshes', []).append(m)
            mesh_map[i] = len(a['meshes']) - 1
        return mesh_map[i]
    by_name = {n['name']: k for k, n in enumerate(b['nodes'])}
    for name in keep:
        node = dict(b['nodes'][by_name[name]])
        if node.get('children') or 'skin' in node:
            raise SystemExit(f'{name} has children or a skin: not expected')
        if 'mesh' in node:
            node['mesh'] = mesh(node['mesh'])
        a['nodes'].append(node)
        a['scenes'][a.get('scene', 0)]['nodes'].append(len(a['nodes']) - 1)
    for key in ('extensionsUsed', 'extensionsRequired'):
        both = sorted(set(a.get(key, [])) | set(b.get(key, [])))
        if both:
            a[key] = both
    while len(abin) % 4:
        abin.append(0)
    a_buffers[0] = {'byteLength': len(abin)}
    a['buffers'] = a_buffers
    text = json.dumps(a, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    blob = b''.join([struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(abin)),
                     struct.pack('<II', len(text), 0x4E4F534A), text, struct.pack('<II', len(abin), 0x004E4942), bytes(abin)])
    open(out, 'wb').write(blob)
    say('SHIPPED', out, len(blob), 'bytes; nodes', [n['name'] for n in a['nodes'] if not n['name'].startswith(M)],
        'images', [i.get('name') for i in a.get('images', [])], 'materials', [m['name'] for m in a.get('materials', [])],
        'clips', [c['name'] for c in a.get('animations', [])])


if ARGS[0] == 'build':
    rules = load_rules(ARGS[4] if len(ARGS) > 4 else None)
    target = rules['decimate']
    while True:
        total = build(ARGS[1], ARGS[2], ARGS[3], target, rules)
        if total <= LIMIT:
            break
        target = int(target * (LIMIT / total) ** 1.3)
        say('OVER', total, 'retry with', target)
elif ARGS[0] == 'colossus':
    colossus_build(*ARGS[1:5])
elif ARGS[0] == 'cutview':
    colossus_cutview(*ARGS[1:5])
elif ARGS[0] == 'ship':
    ship(ARGS[1], ARGS[2], ARGS[3])
elif ARGS[0] == 'fit':
    colossus_fit(ARGS[1], ARGS[2], ARGS[3] if len(ARGS) > 3 else None)
elif ARGS[0] == 'pictures':
    colossus_pictures(ARGS[1], ARGS[2])
elif ARGS[0] == 'raw':
    colossus_raw(ARGS[1], ARGS[2], ARGS[3])
elif ARGS[0] == 'render':
    render(ARGS[1], ARGS[2], set(ARGS[3].split(',')) if len(ARGS) > 3 else None)
