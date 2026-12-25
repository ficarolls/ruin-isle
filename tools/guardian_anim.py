"""Hand-keyed motion for the guardian, the nine-metre stone colossus of the vigil, and the arms it needs for it.

blender -b --factory-startup --python-exit-code 1 -P tools/guardian_anim.py -- COLOSSUS.glb OUT_DIR [none|rows|render [smash]|quick [CLIP]|debug CLIP]
COLOSSUS.glb is the colossus as tools/guardian_pieces.py `colossus` writes it (rig, body, clips Kneel and Stand, the
colossus_* maps; before quantize). Meshopt input is decoded first (npx @gltf-transform/cli copy, OUT_DIR/source.glb).
`none` keys and writes; `rows` renders the rows (v4-<Clip>.jpg) and the Smash's impact still, `render` also the films
(v4-smash-side.mp4; every blow in sequence, v4-blows-side.mp4 and v4-blows-34.mp4), `quick` the rows at half size,
`debug` prints hips, reach, fists and knees per frame of one clip. Renders take the shared GPU lock, .local/gpu.lock of the main checkout or RUIN_ISLE_LOCAL (they wait while another job holds it).

What it writes to OUT_DIR:
- guardian-colossus-anim.glb: the colossus with ape arms and split shoulder plates (reshape(): upper arm x1.10, forearm
  x1.18, fist x1.18 along and x1.08 across, scaled about its own joint in the bind pose, the forearm, hand and finger
  rest bones moved with it, Kneel fitted again so the wrists stay on the bowl; each mantle plate in two overlapping
  rigid parts, the outer one new _PIECE 25 left / 26 right on the upper arm), and the clips at 30 keys a second, each
  starting with the middle of its feet at the origin: IdleBreath; WalkStart, WalkLoop (6.0 m of travel in the hips,
  two slightly different steps of 3.0 m in 66 frames, plants at frames 0 and 33), WalkLook (WalkLoop with head and
  upper chest dipping to look down ahead), WalkStop (from WalkLoop frame 0), WalkStopR (its mirror, from frame 33);
  Turn90L/R (40 frames), Turn45L/R (26), in place; the blows and reactions (every one starts in IdleBreath's pose):
  Smash (186, impact 54, a 3 m step in its last 15 frames, ends 1.5 m on), Fist (58, impact 33), Sweep (66, the arc
  passes the front at 31), Stamp (64, slam 29), Backhand (61, swing 36, ends 2.85 m on), Throw (54, release 24),
  ThrowTwice (69, releases 24 and 39, the second block from the left hand), ThrowOne, StampOne (the left arm lost),
  Charge (116, three strides, leap, both feet land at 86 after 17.7 m), Caught (72, stopped dead at 27), Stagger (90,
  ends 1.6 m back), FlinchL/R (10, additive), KneeCrashL/R (56: the leg gives, a beat, the knee lands at 30, the hand catches at 37), DownedBreathL/R (60, cyclic),
  RiseL/R (30), LimpLoopL/R (66, cyclic, 4.2 m: the broken leg swings out stiff and scrapes 0.5 m on its toe, that fist touches the stone once), Collapse (207, hits the stone at 159).
- report.json (the checks): foot slip of every planted heel and ball (per foot), in the clip and again on the baked
  bones in the world; each foot's contact intervals; for every blow the impact frame and the fists, feet and pelvis
  there relative to the root (game axes: x his left, y up, z forward); leg reach (knee never straight); the largest change of speed per frame of
  hips, chest, head and fists outside the strike frames; the loop's seam; fist to thigh/shin clearance; where the
  stops start against the loop's plants; the Smash's impact frame and fists, and how deep and still they are stuck. anim.blend, frames/, the films and rows (v2-*).

Build of public/guardian.glb and of the plate file that tools/guardian_body.py and .mjs turn into public/guardian-body.glb
(the rig and these clips; after guardian_pieces.py `colossus`, instead of its plain ship order):
  C=<guardian_pieces colossus output>; O=.local/guardian/v2; X="npx -y @gltf-transform/cli@4.5.1"
  blender -b --factory-startup --python-exit-code 1 -P tools/guardian_anim.py -- $C $O none
  uv run --no-project python -I tools/guardian_thin.py $O/guardian-colossus-anim.glb $O/thin.glb <every clip of report.json but playblast, comma-separated>
     (drops the new clips' constant translation and scale channels)
  $X quantize $O/thin.glb q.glb; $X resize q.glb a.glb --width 512 --height 512 --pattern colossus_normal
  $X resize a.glb b.glb --width 256 --height 256 --pattern colossus_occlusion; $X jpeg b.glb c.glb --quality 50 --pattern "colossus_*"
  $X meshopt --level high c.glb m.glb
  blender -b --factory-startup --python-exit-code 1 -P tools/guardian_pieces.py -- ship m.glb public/guardian.glb $O/full.glb
  uv run --no-project python -I tools/glb_unmap.py $O/full.glb $O/full.glb public
  (the maps come out byte for byte as before: the UVs are unchanged)
  uv run --no-project python -I tools/glb_split.py $O/full.glb $O/plates.glb guardian_rig   (PLATES of tools/guardian_body.py)
  uv run --no-project python -I tools/glb_split.py $O/full.glb public/guardian.glb statue_near,statue_near_phone,statue_far,bowl
  tools/guardian_body.py and .mjs with $O/plates.glb (public/guardian-body.glb)
  node tools/guardian_gait.mjs   (the rules' travel table from the new clips)

How it is made: like an animator with a control rig, but the rig is in this file. Every clip is a set of keyed
curves (story poses first, then the in-betweens that make the arcs, the timing in the easing of each key, then the
overlap: chest later than the pelvis, head later than the chest, arms later than the chest, then the settle with an
overshoot). The controls are the body (hips position, lean, roll, twist and facing), the chest, the clavicles, the
head (pushed forward and low, it holds itself level and follows the chest four frames late), two feet (ground point,
facing and the roll over heel or ball, so a planted foot pivots and never slides) and two fists (a hanging swing from
the shoulder with drag in the wrist, or a target in the world). Every foot's slap and every hit sends a short jolt up:
hips, chest, shoulders, head, each later. Legs and arms are solved by two-bone IK in the plane of a pole (knees over
the toes, elbows back and out), then baked into the bones of the Mixamo skeleton. Forward is -Y in Blender (+z in the
game).
"""
import json
import math
import os
import pathlib
import subprocess
import sys

import bpy

# Shared work files: the main checkout's .local, or RUIN_ISLE_LOCAL when a worktree should use another.
def _shared():
    if os.environ.get('RUIN_ISLE_LOCAL'):
        return pathlib.Path(os.environ['RUIN_ISLE_LOCAL'])
    here = pathlib.Path(__file__).resolve().parent.parent
    try:
        common = subprocess.run(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=here,
                                capture_output=True, text=True, check=True).stdout.strip()
        return pathlib.Path(common).parent / '.local'          # the main checkout's, shared by every worktree
    except (OSError, subprocess.CalledProcessError):
        return here / '.local'


SHARED = _shared()
from mathutils import Matrix, Quaternion, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
SOURCE, OUT = pathlib.Path(ARGS[0]), pathlib.Path(ARGS[1])
MODE = ARGS[2] if len(ARGS) > 2 else 'none'
FPS = 30
P = 'mixamorig:'
D = math.radians

# ---------------------------------------------------------------- curves
class Curve:
    """Keys (frame, value, mode). The segment after a key eases by its mode: s smooth (monotone cubic, flat at a
    turning point, so a value never overshoots what was keyed), l linear, i accelerating into the next key (a strike),
    o decelerating out of the key, h hold."""

    def __init__(self, keys=()):
        self.k = []
        for key in keys:
            self.key(*key)

    def key(self, t, v, mode='s'):
        v = tuple(v) if isinstance(v, (tuple, list, Vector)) else (float(v),)
        self.k = [k for k in self.k if abs(k[0] - t) > 1e-6] + [(float(t), v, mode)]
        self.k.sort(key=lambda k: k[0])
        return self

    def _tangent(self, i, c):
        k = self.k
        if i == 0 or i == len(k) - 1:
            return 0.0
        a, b, n = k[i - 1], k[i], k[i + 1]
        d0 = (b[1][c] - a[1][c]) / (b[0] - a[0])
        d1 = (n[1][c] - b[1][c]) / (n[0] - b[0])
        if d0 * d1 <= 0:
            return 0.0
        m = (n[1][c] - a[1][c]) / (n[0] - a[0])
        # Fritsch-Carlson: no overshoot inside a monotone stretch.
        return math.copysign(min(abs(m), 3 * abs(d0), 3 * abs(d1)), m)

    def __call__(self, t):
        k = self.k
        if t <= k[0][0]:
            v = k[0][1]
        elif t >= k[-1][0]:
            v = k[-1][1]
        else:
            i = max(j for j in range(len(k) - 1) if k[j][0] <= t)
            (t0, v0, mode), (t1, v1, _) = k[i], k[i + 1]
            h = t1 - t0
            u = (t - t0) / h
            out = []
            for c in range(len(v0)):
                if mode == 'h':
                    out.append(v0[c])
                elif mode == 'l':
                    out.append(v0[c] + (v1[c] - v0[c]) * u)
                elif mode == 'i':
                    out.append(v0[c] + (v1[c] - v0[c]) * u ** 2.4)
                elif mode == 'o':
                    out.append(v0[c] + (v1[c] - v0[c]) * (1 - (1 - u) ** 2.2))
                else:
                    m0, m1 = self._tangent(i, c) * h, self._tangent(i + 1, c) * h
                    if i > 0 and k[i - 1][2] in ('i', 'o'):
                        m0 = 0.0        # after an impact or an ease-out the key is reached at rest
                    if i + 1 < len(k) - 1 and k[i + 1][2] == 'i':
                        m1 = 0.0        # an accelerating segment starts from rest
                    u2, u3 = u * u, u * u * u
                    out.append((2 * u3 - 3 * u2 + 1) * v0[c] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * v1[c] + (u3 - u2) * m1)
            v = tuple(out)
        return v[0] if len(v) == 1 else Vector(v)


def const(v):
    return Curve([(0, v)])


def smooth(u):
    u = min(1, max(0, u))
    return u * u * (3 - 2 * u)


# ---------------------------------------------------------------- the skeleton
def rot(axis, angle):
    return Matrix.Rotation(angle, 3, Vector(axis))


def frame_of(direction, pole):
    y = direction.normalized()
    x = y.cross(pole).normalized()
    z = x.cross(y)
    return Matrix((x, y, z)).transposed()


class Body:
    def __init__(self, rig):
        self.rig = rig
        mw = rig.matrix_world
        self.s = mw.to_scale().x
        self.t = mw.translation.copy()
        self.bones = rig.data.bones
        self.ML = {}
        for b in self.bones:
            m = b.matrix_local.to_3x3().to_4x4()
            m.translation = self.s * b.head_local + self.t
            self.ML[b.name] = m
        self.rel = {b.name: (self.ML[b.parent.name].inverted() @ self.ML[b.name]) if b.parent else self.ML[b.name]
                    for b in self.bones}
        self.order = [b.name for b in self.bones]
        self.order.sort(key=lambda n: len(self.bones[n].parent_recursive))
        # The pose Stand of the file: what every bone not driven here keeps.
        rig.animation_data.action = bpy.data.actions['Stand']
        bpy.context.scene.frame_set(1)
        self.stand = {}
        for pb in rig.pose.bones:
            m = pb.matrix_basis.copy()
            m.translation = m.translation * self.s
            self.stand[pb.name] = m
        rig.animation_data.action = None
        self.S = self.fk({})
        # Rest frames of the limbs (direction to the next joint, pole): the twist each bone keeps under IK.
        self.limb = {}
        for side, sign in (('Left', 1), ('Right', -1)):
            for chain, pole in (((side + 'UpLeg', side + 'Leg', side + 'Foot'), Vector((0, -1, 0))),
                                ((side + 'Arm', side + 'ForeArm', side + 'Hand'), Vector((sign * .5, 1, 0)))):
                names = [P + n for n in chain]
                pts = [self.ML[n].translation for n in names]
                offs = []
                for i in range(2):
                    f = frame_of(pts[i + 1] - pts[i], pole)
                    offs.append(f.inverted() @ self.ML[names[i]].to_3x3())
                self.limb[names[0]] = (names, (pts[1] - pts[0]).length, (pts[2] - pts[1]).length, offs)

    def fk(self, rots, hips=None):
        """World matrices; rots: bone -> world rotation (3x3) to use instead of the stand's."""
        M = {}
        for n in self.order:
            b = self.bones[n]
            base = (M[b.parent.name] @ self.rel[n]) if b.parent else self.rel[n]
            m = base @ self.stand[n]
            if n in rots:
                r = rots[n].to_4x4()
                r.translation = m.translation
                m = r
            if hips is not None and b.parent is None:
                m = hips
            M[n] = m
        return M

    def bases(self, M):
        out = {}
        for n in self.order:
            b = self.bones[n]
            base = (M[b.parent.name] @ self.rel[n]) if b.parent else self.rel[n]
            m = base.inverted() @ M[n]
            out[n] = (m.translation / self.s, m.to_quaternion().normalized())
        return out


# ---------------------------------------------------------------- the controls of one clip
class Foot:
    """Plants and steps of one foot. A step: peel (heel lifts over the ball), swing, strike (heel first), slap flat."""

    def __init__(self, at, yaw, side):
        self.side, self.at, self.yaw, self.steps = side, Vector((at[0], at[1], 0)), yaw, []
        self.roll0 = 0.0      # the roll it stands with before its first step (a kneeling foot stands on its toes)

    def step(self, peel, lift, land, flat, to, yaw, high=.5, roll_off=D(30), roll_on=D(-13), arc=.12, keep=None):
        last = self.steps[-1] if self.steps else None
        p0 = last['p1'] if last else self.at
        y0 = last['y1'] if last else self.yaw
        r0 = (last.get('keep') or 0.0) if last else self.roll0
        self.steps.append(dict(t=(peel, lift, land, flat), p0=p0, p1=Vector((to[0], to[1], 0)), y0=y0, y1=yaw,
                               high=high, off=roll_off, on=roll_on, arc=arc, keep=keep, r0=r0))
        return self

    def __call__(self, t):
        """Ground point, facing, roll, and which point carries it: 'flat', 'ball', 'heel' or None (in the air)."""
        p, yaw, held = self.at, self.yaw, self.roll0
        for s in self.steps:
            peel, lift, land, flat = s['t']
            r0 = s.get('r0', 0.0)
            if t < peel:
                return s['p0'], s['y0'], r0, 'ball' if r0 > 0 else 'flat'
            if t < lift:
                u = (t - peel) / (lift - peel)
                return s['p0'], s['y0'], r0 + (s['off'] - r0) * u ** 1.6, 'ball'
            if t < land:
                u = (t - lift) / (land - lift)
                # Out of the toe-off slowly, fast through the middle, still moving as the heel reaches the stone.
                e = Curve([(0, 0), (.12, .015), (.32, .12), (.62, .5), (.86, .95), (.94, 1), (1, 1)])(u)
                p = s['p0'].lerp(s['p1'], e)
                way = s['p1'] - s['p0']
                if way.length > .01:
                    side = Vector((-way.y, way.x, 0)).normalized() * self.side
                    p = p + side * s['arc'] * math.sin(math.pi * e)
                p.z = s['high'] * Curve([(0, 0), (.14, .35), (.5, 1), (.72, .75), (.9, .15), (1, 0)])(u)
                if s['high'] == 0:      # a dragged foot: it slides on its toe, the roll eases across
                    r = s['off'] + (s['on'] - s['off']) * smooth(u)
                else:
                    r = Curve([(0, s['off']), (.45, D(-4)), (.82, s['on']), (1, s['on'])])(u)
                return p, s['y0'] + (s['y1'] - s['y0']) * smooth(u * 1.3), r, None
            if t < flat:
                u = (t - land) / (flat - land)
                if s.get('keep') is not None:
                    return s['p1'], s['y1'], s['on'] + (s['keep'] - s['on']) * smooth(u), 'ball'
                return s['p1'], s['y1'], s['on'] * (1 - u ** 2.2), 'heel'
            p, yaw, held = s['p1'], s['y1'], s.get('keep') or 0.0
        return p, yaw, held, 'ball' if held > 0 else 'flat'


class Clip:
    def __init__(self, name, length, cyclic=False):
        self.name, self.length, self.cyclic = name, length, cyclic
        z = ZS
        self.c = dict(
            hips=Curve([(0, (0, 0, z))]), yaw=const(0), lean=const(D(3)), roll=const(0), twist=const(0),
            chest=Curve([(0, (0, 0, 0))]),            # pitch forward, roll left side up, twist left
            neck=Curve([(0, (0, 0, 0))]),             # added to the head's own level look: pitch, roll, yaw
            clavL=Curve([(0, (0, 0))]), clavR=Curve([(0, (0, 0))]),   # raise, forward
            swingL=const(0), swingR=const(0),         # arm swing forward from the hang, radians
            bendL=const(.15), bendR=const(.15),       # how much the hang arm folds at the elbow (0..1)
            worldL=const(0), worldR=const(0),         # 0: hanging fist, 1: fist at the target
            handL=Curve([(0, (0, 0, 0))]), handR=Curve([(0, (0, 0, 0))]),
            poleL=Curve([(0, (1, .7, -.1))]), poleR=Curve([(0, (-1, .7, -.1))]),
            wristL=const(0), wristR=const(0),
            armout=const(0),                          # both arms swung out to the sides (a turn throws them out)
            kneedownL=const(0), kneedownR=const(0),   # 1: that knee points down (kneeling)
        )
        self.feet = [Foot((1.1, .15), D(6), 1), Foot((-1.1, .15), D(-6), -1)]
        self.strike = []          # frames where speed may jump (contact of a blow)
        self.head_follow = .3     # how much of the chest's turn the head takes (it holds itself level)
        self.arm_lag = 4          # frames the hanging arms come after the chest
        self.hits = []            # (frame, strength): a jolt runs up from here besides every foot's slap
        self.lock, self.locked = None, {}   # frames a stuck fist keeps its turn in the world
        self.look = None                    # 0..1 curve: head and chest dip to look down ahead (WalkLook)

    def jolt(self, t, delay):
        """A short jolt up the body: every planted foot's slap (and every hit) kicks it; each part `delay` frames later."""
        out = 0.0
        events = list(self.hits)
        for f in self.feet:
            for s in f.steps:
                events.append((s['t'][3] - 1, s.get('weight', 1.0)))
        for at, strength in events:
            u = t - at - delay
            if 0 < u < 20:      # a smooth bump: up in about 2.5 frames, gone in about 8
                out += strength * (u / 2.5) ** 2 * math.exp(2 * (1 - u / 2.5))
        return out

    def __getitem__(self, k):
        return self.c[k]

    def __setitem__(self, k, v):
        self.c[k] = v


ZS = 4.45        # hips height in the stance: knees never straight
BASE_LEAN, BASE_CHEST, BASE_NECK, BASE_CLAV = D(3), D(8), D(24), D(5)   # the hunter: leaned in, head forward and low
HANG_FWD, HANG_OUT = D(10), D(8)   # the arms hang a little in front and wide
CLEAR_OUT = D(0)                   # a long swing goes a little wider, clear of the thigh
WRIST_DRAG = 1.6                   # how far a fist trails its swing
Y0 = .15         # the feet's ground points stand this far behind the hips (Blender +Y) in the stance
L, T = 3.0, 33   # step length (m) and frames a step


# ---------------------------------------------------------------- the solver
class Solver:
    def __init__(self, body, mesh):
        self.b = body
        B = body
        heel = {}
        groups = {g.index: g.name for g in mesh.vertex_groups}
        for v in mesh.data.vertices:
            for g in v.groups:
                name = groups[g.group]
                if g.weight > .5 and name.endswith('Foot'):
                    p = mesh.matrix_world @ v.co
                    side = 'Left' if 'Left' in name else 'Right'
                    if p.z < .25:
                        heel[side] = max(heel.get(side, -9), p.y)
        self.heel_y = heel
        # The fists' stone in each hand bone's rest frame: where a fist is, and how low it reaches, in any pose.
        self.fist = {}
        for side in ('Left', 'Right'):
            inv = body.ML[P + side + 'Hand'].inverted()
            pts = []
            for v in mesh.data.vertices:
                g = max(v.groups, key=lambda g: g.weight)
                if groups[g.group] == P + side + 'Hand':
                    pts.append(inv @ (mesh.matrix_world @ v.co))
            self.fist[side] = pts[::7]
        # The thigh and shin stone of each side (pieces 19, 20 left; 22, 23 right) in its bone's rest frame.
        piece = mesh.data.attributes['_PIECE'].data
        self.legs = {}
        for side, ids in (('Left', {19: 'UpLeg', 20: 'Leg'}), ('Right', {22: 'UpLeg', 23: 'Leg'})):
            self.legs[side] = {}
            for i_, bone in ids.items():
                inv = body.ML[P + side + bone].inverted()
                pts = [inv @ (mesh.matrix_world @ v.co) for v in mesh.data.vertices if round(piece[v.index].value) == i_]
                self.legs[side][bone] = pts[::4]
        self.hipsS = B.S[P + 'Hips'].to_3x3()
        self.headS = B.S[P + 'Head'].to_3x3()
        self.chestS = B.S[P + 'Spine2'].to_3x3()
        self.hang = {}
        for side, sign in (('Left', 1), ('Right', -1)):
            hang = B.S[P + side + 'Hand'].translation - B.S[P + side + 'Arm'].translation
            self.hang[side] = rot((0, 1, 0), -sign * HANG_OUT) @ rot((1, 0, 0), -HANG_FWD) @ hang
        self.footR = {s: B.ML[P + s + 'Foot'].to_3x3() for s in ('Left', 'Right')}
        self.toeR = {s: B.ML[P + s + 'ToeBase'].to_3x3() for s in ('Left', 'Right')}
        # Foot geometry from the rest pose: ankle above its ground point, the ball, and the heel at the stone.
        self.foot = {}
        for s in ('Left', 'Right'):
            ankle = B.ML[P + s + 'Foot'].translation
            ball = B.ML[P + s + 'ToeBase'].translation
            g = Vector((ankle.x, ankle.y, 0))
            self.foot[s] = dict(g=g, ankle=ankle - g, ball=Vector((ball.x - g.x, ball.y - g.y, 0)),
                                heel=Vector((0, self.heel_y.get(s, ankle.y + HEEL) - ankle.y - .05, 0)), toe=Vector((ball.x - g.x, ball.y - g.y - .7, 0)))

    def fist_at(self, M, side):
        """The fist's middle and its lowest stone in the world, for a pose."""
        pts = [M[P + side + 'Hand'] @ p for p in self.fist[side]]
        mid = sum(pts, Vector()) / len(pts)
        return mid, min(p.z for p in pts)

    @staticmethod
    def char(yaw, pitch=0, roll=0, twist=0):
        """A turn in the body's frame: facing yaw (left +), pitch forward, roll left side up, twist left."""
        return rot((0, 0, 1), yaw + twist) @ rot((1, 0, 0), pitch) @ rot((0, -1, 0), roll)

    def spine(self, clip, t):
        c = clip.c
        yaw, lean, roll, twist = c['yaw'](t), c['lean'](t) + BASE_LEAN, c['roll'](t), c['twist'](t)
        hips_r = self.char(yaw, lean, roll, twist) @ self.hipsS
        jolt = clip.jolt(t, 1)
        h = Matrix.Translation(c['hips'](t) - Vector((0, 0, .05 * jolt))) @ hips_r.to_4x4()
        pitch, croll, ctwist = c['chest'](t)
        pitch += BASE_CHEST + D(2.5) * clip.jolt(t, 2.5) + (D(8) * clip.look(t) if clip.look else 0)
        rots = {}
        M = self.b.fk(rots, hips=h)
        Rb = rot((0, 0, 1), yaw)
        for name, share in (('Spine', .3), ('Spine1', .35), ('Spine2', .35)):
            n = P + name
            r = Rb @ rot((0, 0, 1), ctwist * share) @ rot((1, 0, 0), pitch * share) @ rot((0, -1, 0), croll * share) @ Rb.transposed()
            rots[n] = r @ (M[n].to_3x3() if n not in rots else rots[n])
            M = self.b.fk(rots, hips=h)
        return M, rots, h

    def solve(self, clip, t, drop=0.0):
        B, c = self.b, clip.c
        M, rots, h = self.spine(clip, t)
        if drop:
            h = Matrix.Translation((0, 0, -drop)) @ h
            M = B.fk(rots, hips=h)
        yaw = c['yaw'](t)
        Rb = rot((0, 0, 1), yaw)
        chest = M[P + 'Spine2'].to_3x3() @ self.chestS.transposed()
        # The head holds itself level and comes after the chest, four frames late, by a third.
        lag = 4
        Ml, _, _ = self.spine(clip, t - lag)
        late = Ml[P + 'Spine2'].to_3x3() @ self.chestS.transposed()
        late_q = late.to_quaternion()
        yaw_late = c['yaw'](t - lag)
        level = Quaternion((0, 0, 1), yaw_late)
        q = level.slerp(late_q, clip.head_follow)
        n_pitch, n_roll, n_yaw = c['neck'](t)
        n_pitch += D(2) * clip.jolt(t, 5) + (D(17) * clip.look(t) if clip.look else 0)
        want = (q.to_matrix() @ rot((0, 0, 1), n_yaw + (yaw - yaw_late) * .5) @ rot((1, 0, 0), n_pitch) @ rot((0, -1, 0), n_roll)) @ self.headS
        # The neck is pushed forward and low (the hunter's look), the head then holds itself level on its prey.
        neck = P + 'Neck'
        rots[neck] = Rb @ rot((1, 0, 0), BASE_NECK) @ Rb.transposed() @ M[neck].to_3x3()
        M = B.fk(rots, hips=h)
        have = M[P + 'Head'].to_3x3()
        delta = (want @ have.transposed()).to_quaternion()
        rots[neck] = Quaternion().slerp(delta, .2).to_matrix() @ rots[neck]
        M = B.fk(rots, hips=h)
        rots[P + 'Head'] = want
        # Clavicles in the chest's frame.
        for side, sign in (('Left', 1), ('Right', -1)):
            n = P + side + 'Shoulder'
            raise_, fwd = c['clav' + side[0]](t)
            raise_ += BASE_CLAV - D(4) * clip.jolt(t, 3.5)
            r = chest @ rot((0, -sign, 0), raise_) @ rot((0, 0, -sign), fwd) @ chest.transposed()
            rots[n] = r @ M[n].to_3x3()
        M = B.fk(rots, hips=h)
        # Legs.
        info = {}
        for i, side in enumerate(('Left', 'Right')):
            g, fyaw, roll, carry = clip.feet[i](t)
            ankle, Rf, Rt = self.foot_pose(side, g, fyaw, roll)
            pole = rot((0, 0, 1), fyaw) @ Vector((0, -1, 0))
            pole = (pole + Rb @ Vector((0, -1, 0))).normalized()
            down = c['kneedown' + side[0]](t)      # a kneeling knee points down to the stone
            if down:
                pole = (pole + Vector((0, 0, -3 * down))).normalized()
            reach = self.ik(rots, M, P + side + 'UpLeg', ankle, pole)
            rots[P + side + 'Foot'] = Rf
            rots[P + side + 'ToeBase'] = Rt
            info[side] = dict(reach=reach, carry=carry)
            M = B.fk(rots, hips=h)
        # Arms.
        if clip.arm_lag != lag:
            Ma, _, _ = self.spine(clip, t - clip.arm_lag)
            late = Ma[P + 'Spine2'].to_3x3() @ self.chestS.transposed()
        for side, sign in (('Left', 1), ('Right', -1)):
            k = side[0]
            shoulder = M[P + side + 'Arm'].translation
            swing, bend = c['swing' + k](t), c['bend' + k](t)
            # The hanging arm rides on the chest some frames late, swung forward from the shoulder.
            out = c['armout'](t) + CLEAR_OUT * max(0, abs(swing) - D(14)) / D(14)
            v = late @ (rot((0, 1, 0), -sign * out) @ rot((1, 0, 0), -swing) @ self.hang[side]) * (1 - .25 * bend)
            hung = shoulder + v
            w = c['world' + k](t)
            target = hung.lerp(c['hand' + k](t), w) if w else hung
            p = c['pole' + k](t)
            pole = Rb @ Vector(p)
            reach = self.ik(rots, M, P + side + 'Arm', target, pole)
            M = B.fk(rots, hips=h)
            fore = M[P + side + 'ForeArm'].to_3x3()
            hand = fore @ B.rel[P + side + 'Hand'].to_3x3()
            wr = c['wrist' + k](t)
            if wr:
                axis = fore @ Vector((1, 0, 0))
                hand = rot(axis, wr) @ hand
            # Drag in the wrist: the fist trails its own swing.
            drag = WRIST_DRAG * (swing - c['swing' + k](t - 3)) * (1 - w)
            if drag:
                hand = rot(Rb @ Vector((1, 0, 0)), drag) @ hand
            if clip.lock and clip.lock[0] - 2 < t < clip.lock[1] + 2:
                # A stuck fist keeps its turn in the stone: the arm pivots about the wrist, the fist does not creep.
                key = (side, clip.lock[0])
                if key not in clip.locked:
                    clip.locked[key] = None
                    Ml, _ = self.solve(clip, clip.lock[0])
                    clip.locked[key] = Ml[P + side + 'Hand'].to_3x3().to_quaternion()
                if clip.locked[key] is not None:
                    k_ = smooth((t - clip.lock[0] + 2) / 2) * smooth((clip.lock[1] + 2 - t) / 2)
                    hand = hand.to_quaternion().slerp(clip.locked[key], k_).to_matrix()
            rots[P + side + 'Hand'] = hand
            info[side + 'Arm'] = reach
        M = B.fk(rots, hips=h)
        return M, info

    def foot_pose(self, side, g, yaw, roll):
        f = self.foot[side]
        pivot = f['ball'] if roll > 0 else f['heel']
        R = rot((1, 0, 0), roll)
        ankle = pivot + R @ (f['ankle'] - pivot)
        Y = rot((0, 0, 1), yaw)
        ankle_w = Vector(g) + Y @ ankle
        Rf = Y @ R @ self.footR[side]
        Rt = Y @ (self.toeR[side] if roll > 0 else R @ self.toeR[side])
        return ankle_w, Rf, Rt

    def ik(self, rots, M, root, target, pole):
        names, a, b, offs = self.b.limb[root]
        start = M[names[0]].translation
        along = target - start
        d = along.length
        full = a + b
        d = min(max(d, abs(a - b) + .01), full * .999)
        along.normalize()
        x = (a * a - b * b + d * d) / (2 * d)
        y = math.sqrt(max(0, a * a - x * x))
        out = (pole - along * pole.dot(along)).normalized()
        mid = start + along * x + out * y
        end = start + along * d
        rots[names[0]] = frame_of(mid - start, pole) @ offs[0]
        rots[names[1]] = frame_of(end - mid, pole) @ offs[1]
        return (target - start).length / full

    def reach_drop(self, clip, t, limit=.965):
        """How far the hips must come down so no planted leg is straighter than `limit` of its length."""
        M, rots, h = self.spine(clip, t)
        need = 0.0
        for i, side in enumerate(('Left', 'Right')):
            g, fyaw, roll, carry = clip.feet[i](t)
            if carry is None:       # a foot in the air follows its leg; only a foot on the stone holds the hips
                continue
            ankle, _, _ = self.foot_pose(side, g, fyaw, roll)
            names, a, b, _ = self.b.limb[P + side + 'UpLeg']
            hip = M[names[0]].translation
            Lm = (a + b) * limit
            dx = Vector((hip.x - ankle.x, hip.y - ankle.y)).length
            dz = hip.z - ankle.z
            if dx * dx + dz * dz > Lm * Lm:
                need = max(need, dz - math.sqrt(max(0, Lm * Lm - dx * dx)))
        return need


HEEL = .62   # the heel's ground point behind the ankle's (m)


# ---------------------------------------------------------------- the clips
def walk(cycles=2, look=None):
    """WalkStart, `cycles` loops of two steps, WalkStop: one take, so every joint is continuous. The two steps differ a
    little (the left step a longer arm swing and a deeper drop, the right step more shoulder roll) so the loop does not
    read as a loop. `look`: the loop index in which head and upper chest dip to look down at a spot ~4 m ahead."""
    start = 40                         # the left heel strikes: the loop begins here
    stop = start + 2 * T * cycles      # the last left strike: the stop begins here
    end = stop + 66
    c = Clip('Walk', end)
    left, right = c.feet
    # --- WalkStart: the weight goes onto the right foot first, then the left foot takes the first step.
    left.step(10, 17, start, start + 4, (1.1, Y0 - L), D(6), high=.45, roll_off=D(22))
    # --- the loop: each foot plants 2L ahead of where it was.
    for k in range(cycles):
        t0 = start + 2 * T * k
        right.step(t0 + 1, t0 + 7, t0 + T, t0 + T + 4, (-1.1, Y0 - L * (2 * k + 2)), D(-6))
        left.step(t0 + T + 1, t0 + T + 7, t0 + 2 * T, t0 + 2 * T + 4, (1.1, Y0 - L * (2 * k + 3)), D(6))
    # --- WalkStop: the right foot comes up beside the left, a lower and shorter step.
    fl = Y0 - L * (2 * cycles + 1)
    right.step(stop + 1, stop + 8, stop + 30, stop + 35, (-1.1, fl), D(-6), high=.4, roll_off=D(24))

    v = L / T
    hips, chest, lean, roll, twist = c['hips'], c['chest'], c['lean'], c['roll'], c['twist']
    # Start: settle, shift onto the right leg (lower, over it), lean into the walk, fall forward into the step.
    hips.key(0, (0, 0, ZS)).key(6, (-.04, 0, ZS - .03)).key(16, (-.38, -.02, ZS - .10)).key(20, (-.40, -.08, ZS - .08))
    hips.key(26, (-.37, -.30, ZS - .06)).key(32, (-.27, -.60, ZS - .11)).key(36, (-.14, -.87, ZS - .15))
    lean.key(0, D(3)).key(10, D(3)).key(30, D(7))
    roll.key(0, 0).key(14, D(-3.5)).key(30, D(-2))
    twist.key(0, 0).key(20, D(3)).key(start + 2, D(-6))
    chest.key(0, (0, 0, 0)).key(12, (D(-1), D(1.5), 0)).key(32, (D(5), D(1), D(5)))
    c['swingL'].key(0, 0).key(20, D(-6)).key(start + 4, D(-14))
    c['swingR'].key(0, 0).key(22, D(8)).key(start + 4, D(17))
    c['neck'].key(0, (0, 0, 0)).key(18, (D(-3), 0, 0)).key(40, (0, 0, 0))
    # Loop: one key set per heel strike; the pelvis is lowest three frames after the strike, the chest later.
    contacts = [(start + T * j, 1 if j % 2 == 0 else -1) for j in range(2 * cycles + 1)]
    for tc, sigma in contacts:
        f_front = L * (1 + (tc - start) / T) - Y0     # forward distance of the foot that strikes
        last = tc == stop
        hips_f = lambda t: (f_front - .56 * L) + v * (t - tc) - .17 * v * T / (2 * math.pi) * (
            math.sin(2 * math.pi * (t - tc - 3) / T) - math.sin(2 * math.pi * -3 / T))
        span = range(0, 31, 3) if not last else range(0, 7, 3)     # the stop begins as the loop's plant does
        for dt in span:
            t = tc + dt
            x = sigma * .34 * math.sin(math.pi * min(1, max(0, (dt + 1.5) / 33)))
            low = -.45 if sigma > 0 else -.41
            z = ZS + Curve([(0, -.25), (6, low), (14, -.22), (21, .02), (33, -.25)])(dt)
            hips.key(t, (x, -hips_f(t), z))
        if True:
            lean.key(tc + 4, D(8))
            roll.key(tc + 3, sigma * D(5))
            twist.key(tc + 2, -sigma * D(9))
            chest.key(tc + 6, (D(5.5), -sigma * D(3.5), sigma * D(11)))
            if not last:
                lean.key(tc + 20, D(6))
                chest.key(tc + 22, (D(3.5), -sigma * D(1), sigma * D(3)))
            arm_fwd, arm_back = ('swingR', 'swingL') if sigma > 0 else ('swingL', 'swingR')
            more = 1.12 if sigma > 0 else 1.0
            c[arm_fwd].key(tc + 6, D(24) * more)
            c[arm_back].key(tc + 6, D(-19) * more)
            c['bend' + arm_fwd[-1]].key(tc + 7, .4)
            c['bend' + arm_back[-1]].key(tc + 7, .12)
            # The shoulders roll like a gorilla's: the forward arm's shoulder goes forward and down, a little late.
            roll_more = 1.0 if sigma > 0 else 1.4
            c['clav' + arm_fwd[-1]].key(tc + 5, (D(-3) * roll_more, D(9) * roll_more))
            c['clav' + arm_back[-1]].key(tc + 5, (D(2) * roll_more, D(-6) * roll_more))
            c['neck'].key(tc + 8, (D(1.5), 0, 0))
            if not last:
                c['neck'].key(tc + 24, (D(-.5), 0, 0))
    # Stop: the body still travels; the right foot lands beside the left, the body overshoots and settles back.
    fs = -fl
    hips.key(stop + 14, (.26, -(fs - .95), ZS - .2))
    hips.key(stop + 24, (.16, -(fs - .35), ZS - .06))
    hips.key(stop + 33, (-.05, -(fs + Y0 + .04), ZS - .19))
    hips.key(stop + 40, (-.09, -(fs + Y0 + .16), ZS - .16))
    hips.key(stop + 50, (.02, -(fs + Y0 + .07), ZS + .02))
    hips.key(stop + 58, (.0, -(fs + Y0 + .02), ZS - .01))
    hips.key(stop + 66, (0, -(fs + Y0), ZS))
    lean.key(stop + 30, D(7)).key(stop + 40, D(6)).key(stop + 54, D(2)).key(stop + 66, D(3))
    roll.key(stop + 12, D(2.5)).key(stop + 34, D(-1.5)).key(stop + 48, D(.5)).key(stop + 66, 0)
    twist.key(stop + 20, D(-1)).key(stop + 34, D(3)).key(stop + 48, D(-.8)).key(stop + 66, 0)
    chest.key(stop + 22, (D(4), D(-1), D(2)))
    chest.key(stop + 37, (D(8.5), D(1.5), D(-3))).key(stop + 50, (D(-1.5), D(-.5), D(1))).key(stop + 66, (0, 0, 0))
    c['swingR'].key(stop + 20, D(4)).key(stop + 38, D(11)).key(stop + 52, D(-3)).key(stop + 66, 0)
    c['swingL'].key(stop + 22, D(-4)).key(stop + 39, D(8)).key(stop + 53, D(-2.5)).key(stop + 66, 0)
    c['bendR'].key(stop + 20, .15).key(stop + 40, .25).key(stop + 66, .06)
    c['bendL'].key(stop + 20, .05).key(stop + 40, .2).key(stop + 66, .06)
    c['neck'].key(stop + 40, (D(-2), 0, 0)).key(stop + 56, (D(.8), 0, 0)).key(stop + 66, (0, 0, 0))
    c['clavL'].key(stop + 20, (0, D(-1))).key(stop + 66, (0, 0))
    c['clavR'].key(stop + 20, (D(-1), D(2))).key(stop + 66, (0, 0))
    c.head_follow, c.arm_lag = .12, 6
    if look is not None:
        a = start + 2 * T * look
        c.look = Curve([(a, 0), (a + 16, 1), (a + 44, 1), (a + 2 * T, 0)])
    c.marks = dict(start=start, stop=stop, end=end)
    return c


def turn(angle=90, n=40):
    """Turn90L (40 frames) or Turn45L (26): fast enough for the fight. The head looks first, the chest leads the hips
    by 3-4 frames; the inner (left) foot turns quickly in place, the outer foot comes round, the hips dip on each plant
    and stay over the origin; the arms swing out late; the facing ends exactly at the angle."""
    a, k = D(angle), n / 40
    c = Clip(f'Turn{angle}L', n)
    left, right = c.feet
    to = lambda x, y: tuple(rot((0, 0, 1), a) @ Vector((x, y, 0)))[:2]
    f = lambda t: round(t * k, 2)
    left.step(f(2), f(4), f(13), f(15), to(1.1, .15), D(6) + a, high=.15, roll_off=D(10), arc=0)
    right.step(f(12), f(15), f(30), f(33), to(-1.1, .15), D(-6) + a, high=.35 if angle > 50 else .25, roll_off=D(20), arc=0)
    left.steps[0]['weight'] = .6
    side = lambda s, z: (s * math.cos(a * .5), s * math.sin(a * .5), z)
    c['hips'] = Curve([(0, (0, 0, ZS)), (f(6), (-.12, 0, ZS - .05)), (f(11), (-.16, .02, ZS - .07)),
                       (f(16), (.04, .02, ZS - .15)), (f(22), side(.16, ZS - .08)), (f(32), side(.0, ZS - .16)),
                       (f(36), side(-.03, ZS - .05)), (n, (0, 0, ZS))])
    c['yaw'] = Curve([(0, 0), (f(7), .1 * a), (f(15), .45 * a), (f(26), .86 * a), (f(33), 1.03 * a), (n, a)])
    c['lean'] = Curve([(0, D(3)), (f(14), D(5)), (f(32), D(5)), (n, D(3))])
    c['roll'] = Curve([(0, 0), (f(6), D(-3)), (f(18), D(2.5)), (f(32), D(-1.5)), (n, 0)])
    c['twist'] = Curve([(0, 0), (f(14), D(-3)), (f(30), D(2)), (n, 0)])
    # the chest is ahead of the hips by about the turn they make in 3-4 frames; the head ahead of the chest
    c['chest'] = Curve([(0, (0, 0, 0)), (f(6), (D(-1), D(1), .11 * a)), (f(13), (D(2), D(1), .13 * a)),
                        (f(24), (D(3), D(-1), .06 * a)), (f(32), (D(2), 0, -.03 * a)), (n, (0, 0, 0))])
    c['neck'] = Curve([(0, (0, 0, 0)), (f(4), (D(-2), 0, .15 * a)), (f(11), (D(-1), 0, .14 * a)),
                       (f(22), (0, 0, .04 * a)), (f(30), (D(1), 0, -.03 * a)), (n, (0, 0, 0))])
    out = D(10) * (angle / 90) ** 1.5
    c['armout'] = Curve([(0, 0), (f(16), out * .5), (f(27), out), (f(34), out * .35), (n, 0)])
    w = (angle / 90) ** .7
    c['swingL'] = Curve([(0, 0), (f(10), D(-5) * w), (f(24), D(7) * w), (f(33), D(-2) * w), (n, 0)])
    c['swingR'] = Curve([(0, 0), (f(12), D(6) * w), (f(26), D(-5) * w), (f(34), D(1.5) * w), (n, 0)])
    c['clavL'] = Curve([(0, (0, 0)), (f(14), (D(-2), D(3))), (f(30), (D(1), D(-2))), (n, (0, 0))])
    c['clavR'] = Curve([(0, (0, 0)), (f(14), (D(1), D(-3))), (f(30), (D(-2), D(2))), (n, (0, 0))])
    return c


def rest_keys(c, *frames):
    """Key every control at these frames to IdleBreath's first pose, so a blow starts and ends where the idle is."""
    base = idle()
    for name, cur in base.c.items():
        v = cur(0)
        for t in frames:
            c[name].key(t, v)


def smash():
    """Smash, the whole body as the hammer (round 4): from the idle, the weight back on the right leg, the chest open,
    both fists high behind the head, a moving hold; then, in the last 15 frames, a 3 m step in with the left foot and
    the fall: the hips go first, the right heel comes off the floor and the rear leg stretches long behind, the chest
    pitches to about 78 degrees (nearly level), the head stays up on the prey, the mantle rides up; the fists strike
    together at frame 54, well in front of the front foot, sunk a quarter metre. The chest bounces, the fists are
    stuck. The right foot comes up beside the left, two heaves, he tears free and staggers back three steps."""
    n = 186
    c = Clip('Smash', n)
    rest_keys(c, 0)
    left, right = c.feet
    left.step(38, 41, 51, 53, (1.3, -3.6), D(10), high=.5, roll_off=D(22), arc=.05)
    right.step(40, 44, 66, 69, (-1.15, .1), D(-8), high=SM_HEEL, roll_off=D(40), roll_on=D(-6), arc=.0)   # flung up behind
    right.steps[0]['weight'] = .6
    right.step(74, 77, 92, 95, (-1.25, -2.95), D(-12), high=.35, roll_off=D(20), arc=.0)     # then set beside
    right.step(126, 129, 140, 143, (-1.15, -.95), D(-6), high=.3, roll_off=D(18), arc=.0)
    left.step(142, 145, 157, 160, (1.15, -1.35), D(6), high=.35, roll_off=D(18), arc=.0)
    right.step(158, 161, 170, 173, (-1.1, -1.35), D(-6), high=.2, roll_off=D(12), arc=.0)
    hit, free = 54, 120
    c.strike = list(range(41, hit + 4)) + list(range(free - 2, free + 3))     # the whole fall is the blow
    c.hits = [(hit, 1.0), (free, .6)]
    hips = c['hips']
    hips.key(8, (.0, .0, ZS - .06)).key(22, (-.24, .24, ZS)).key(34, (-.3, .36, ZS + .08))
    hips.key(41, (-.3, .38, ZS + .1), 'i').key(hit, (.15, -3.2, SM_HIP), 'o')
    hips.key(hit + 4, (.18, -3.31, SM_HIP - .12)).key(hit + 9, (.17, -3.27, SM_HIP - .06)).key(hit + 20, (.16, -3.25, SM_HIP - .07))
    hips.key(98, (.16, -3.25, SM_HIP - .1)).key(104, (.12, -3.2, SM_HIP - .2)).key(109, (.13, -3.25, SM_HIP - .1))
    hips.key(114, (.1, -3.19, SM_HIP - .22)).key(free, (.08, -3.1, SM_HIP - .12))
    hips.key(130, (.05, -2.2, ZS - .25)).key(140, (-.15, -1.1, ZS - .28)).key(156, (.1, -1.45, ZS - .15))
    hips.key(170, (-.04, -1.5, ZS - .1)).key(178, (0, -1.5, ZS + .02)).key(n, (0, -1.5, ZS))
    c['lean'] = Curve([(0, 0), (10, D(2)), (34, D(-7)), (41, D(-8), 'i'), (hit, D(SM_LEAN), 'o'), (hit + 5, D(SM_LEAN + 3)),
                       (98, D(SM_LEAN + 2)), (104, D(SM_LEAN - 1)), (109, D(SM_LEAN + 2)), (114, D(SM_LEAN - 2)), (free, D(SM_LEAN - 4)), (130, D(8)), (140, D(-6)),
                       (152, D(3)), (170, D(-1)), (n, 0)])
    c['roll'] = Curve([(0, D(.8)), (24, D(-4)), (40, D(-4)), (hit, D(2)), (free, D(-1)), (140, D(-3)), (160, D(1)), (n, 0)])
    c['twist'] = Curve([(0, 0), (24, D(-6)), (40, D(-8)), (hit, D(1)), (free, D(1)), (140, D(4)), (160, D(-1)), (n, 0)])
    c['chest'] = Curve([(0, (D(.8), D(.4), 0)), (20, (D(-14), D(-2), D(-5))), (34, (D(-20), D(-2), D(-6))),
                        (41, (D(-21), D(-2), D(-6)), 'i'), (hit, (D(SM_CHEST), D(1), 0), 'o'), (hit + 3, (D(SM_CHEST + 4), D(1), 0)),
                        (hit + 6, (D(SM_CHEST - 3), 0, 0)), (hit + 10, (D(SM_CHEST + 1), 0, 0)), (hit + 18, (D(SM_CHEST), 0, 0)),
                        (98, (D(SM_CHEST), 0, 0)), (104, (D(SM_CHEST - 3), 0, D(-3))), (109, (D(SM_CHEST), 0, 0)),
                        (114, (D(SM_CHEST - 4), 0, D(3))), (free, (D(SM_CHEST - 5), 0, 0)),
                        (130, (D(-4), D(1), D(3))), (140, (D(-10), 0, 0)), (152, (D(4), 0, D(-1))), (170, (D(-1), 0, 0)),
                        (n, (D(.8), D(.4), 0))])
    c['neck'] = Curve([(0, (D(.6), 0, D(-1.5))), (34, (D(-6), 0, 0)), (hit, (D(SM_NECK), 0, 0)), (hit + 4, (D(SM_NECK + 4), 0, 0)),
                       (free, (D(SM_NECK + 6), 0, 0)), (140, (D(-6), 0, 0)), (160, (D(2), 0, 0)), (n, (D(.6), 0, D(-1.5)))])
    for k, sign, late in (('L', 1, 0), ('R', -1, 1)):
        c['clav' + k] = Curve([(0, (0, 0)), (20, (D(10), D(-6))), (34 + late, (D(18), D(-12))), (41, (D(19), D(-12)), 'i'),
                               (hit, (D(SM_CLAV), D(32)), 'o'), (hit + 4, (D(SM_CLAV - 2), D(35))), (hit + 20, (D(SM_CLAV - 1), D(33))),
                               (98, (D(SM_CLAV - 1), D(33))), (104, (D(SM_CLAV + 3), D(31))), (109, (D(SM_CLAV - 1), D(33))),
                               (114, (D(SM_CLAV + 3), D(31))),
                               (free + 4, (D(2), D(8))), (140, (D(4), D(-4))), (160, (D(-1), 0)), (n, (0, 0))])
        up = (sign * 1.7, .5 + .1 * late, 8.3 - .1 * late)
        stuck = (SM_X + sign * SM_W, SM_Y + .12 * late, SM_Z + .14 * (1 - late) - .16 * late)
        c['world' + k] = Curve([(0, 0), (12, 0), (30, 1), (free + 1, 1), (136, 0)])
        c['hand' + k] = Curve([(0, (sign * 2.6, .2, 3.8)), (12, (sign * 2.7, -.3, 4.0)), (24, (sign * 2.1, .2, 6.6)),
                               (33 + late, up), (41 + late, (up[0], up[1] + .1, up[2] + .15), 'i'),
                               (hit, stuck, 'h'), (free - 3, stuck, 'l'),
                               (free, (stuck[0], stuck[1] + .1, stuck[2] + .3)),
                               (128, (sign * 1.6, -3.4, 3.1)), (136, (sign * 2.2, -2.4, 3.7))])
        c['pole' + k] = Curve([(0, (sign, .7, -.1)), (22, (sign, -.2, -.3)), (34, (sign, -.8, .3)),
                               (hit, (sign * 1.3, .2, .4)), (free, (sign, .5, .1)), (136, (sign, .7, -.1))])
        c['swing' + k] = Curve([(0, 0), (free + 10, D(12)), (146, D(-6)), (160, D(2)), (n, 0)])
        c['bend' + k] = Curve([(0, .15), (free + 10, .4), (160, .15)])
        c['wrist' + k] = Curve([(0, 0), (24, D(-25)), (40, D(-35)), (hit, D(14)), (free - 3, D(14)), (130, 0)])
    c.lock = (hit + 12, free - 3)
    c.marks = dict(hit=hit, free=free, end_root=(0, -1.5))
    return c


SM_X, SM_W, SM_Y, SM_Z = .15, .9, -6.52, 1.12 
SM_CLAV = 26

SM_HIP, SM_LEAN, SM_CHEST, SM_NECK, SM_HEEL = 3.4, 45, 50, -30, 3.2   # the falling line at impact
    # the stuck wrists: middle, half width, forward (Blender -Y), height


def fist():
    """Fist (right): 33 frames of wind-up (the weight back over the right leg, the chest turned away, the right fist
    drawn back by the ear, the left arm out in front), the left foot steps in, the hips drive, the shoulder follows,
    the fist lands at frame 33 about 3.1 m in front of the root at a metre's height; 25 frames back to the stance."""
    n = 58
    c = Clip('Fist', n)
    rest_keys(c, 0, n)
    left, right = c.feet
    left.step(22, 24, 31, 33, (1.2, -1.8), D(10), high=.35, roll_off=D(18), arc=.05)
    left.step(40, 43, 52, 54, (1.1, .15), D(6), high=.3, roll_off=D(16), arc=0)
    hit = 33
    c.strike = list(range(hit - 4, hit + 6))     # the late arms take the impact's snap after it
    c.hits = [(hit, .7)]
    c['hips'] = Curve([(0, (.03, 0, ZS)), (8, (-.1, .05, ZS - .08)), (20, (-.34, .26, ZS - .05)), (24, (-.34, .26, ZS - .06), 'i'),
                       (hit, (.1, -1.55, ZS - .45), 'o'), (hit + 4, (.12, -1.62, ZS - .5)), (hit + 9, (.1, -1.58, ZS - .45)),
                       (47, (.02, -1.1, ZS - .25)), (54, (.04, -.25, ZS - .12)), (n, (.03, 0, ZS))])
    c['twist'] = Curve([(0, 0), (20, D(-22)), (24, D(-23), 'i'), (hit, D(22), 'o'), (hit + 5, D(23)), (46, D(4)), (n, 0)])
    c['lean'] = Curve([(0, 0), (20, D(-3)), (24, D(-3), 'i'), (hit, D(19), 'o'), (hit + 5, D(20)), (48, D(4)), (n, 0)])
    c['roll'] = Curve([(0, D(.8)), (20, D(-4)), (hit, D(3)), (48, D(-1)), (n, D(.8))])
    c['chest'] = Curve([(0, (D(.8), D(.4), 0)), (20, (D(-4), D(-2), D(-18))), (25, (D(-4), D(-2), D(-19)), 'i'),
                        (hit, (D(10), D(2), D(14)), 'o'), (hit + 4, (D(13), D(2), D(18))), (hit + 9, (D(10), D(1), D(12))),
                        (48, (D(2), 0, D(-2))), (n, (D(.8), D(.4), 0))])
    c['neck'] = Curve([(0, (D(.6), 0, D(-1.5))), (20, (D(-2), 0, D(20))), (hit, (D(-4), 0, D(-14))), (48, (0, 0, D(2))),
                       (n, (D(.6), 0, D(-1.5)))])
    c['clavR'] = Curve([(0, (0, 0)), (20, (D(6), D(-14))), (26, (D(6), D(-15)), 'i'), (hit, (D(-3), D(28)), 'o'),
                        (hit + 5, (D(-3), D(29))), (48, (0, D(2))), (n, (0, 0))])
    c['clavL'] = Curve([(0, (0, 0)), (20, (D(2), D(8))), (hit, (D(2), D(-10))), (48, (0, 0)), (n, (0, 0))])
    c['worldR'] = Curve([(0, 0), (6, 0), (16, 1), (hit + 8, 1), (52, 0), (n, 0)])
    c['handR'] = Curve([(0, (-2.6, .2, 3.8)), (16, (-2.1, 1.3, 5.6)), (22, (-1.9, 1.6, 5.9)), (26, (-1.9, 1.55, 5.85), 'i'),
                        (hit, (FI_X, FI_Y, FI_Z), 'o'), (hit + 4, (FI_X, FI_Y - .1, FI_Z)), (hit + 10, (-1.2, -2.2, 2.6)),
                        (52, (-2.4, -.3, 3.6))])
    c['poleR'] = Curve([(0, (-1, .7, -.1)), (16, (-1, .5, -.6)), (hit, (-.7, .4, -.8)), (52, (-1, .7, -.1))])
    c['wristR'] = Curve([(0, 0), (20, D(-20)), (hit, D(5)), (50, 0)])
    c['swingL'] = Curve([(0, 0), (20, D(-4)), (hit, D(12)), (hit + 6, D(16)), (50, D(2)), (n, 0)])
    c['bendL'] = Curve([(0, .15), (20, .5), (hit, .2), (n, .15)])
    c['poleL'] = Curve([(0, (1, .7, -.1)), (22, (1, .2, -.3)), (hit, (1, -.1, -.5)), (50, (1, .7, -.1))])
    c.arm_lag = 2
    c.marks = dict(hit=hit)
    return c


FI_X, FI_Y, FI_Z = -.5, -2.8, 2.0     # the right wrist at the Fist's impact


def sweep():
    """Sweep (right): the body sinks and winds to his left, the right fist low across by the left knee; the arc runs
    from his left to his right through the front at frame 31, low (under .35 m) at 4-5.5 m from the root, 10 frames of
    follow-through out to his right, then 25 frames back to the stance."""
    n = 66
    c = Clip('Sweep', n)
    rest_keys(c, 0, n)
    left, right = c.feet
    left.step(14, 17, 26, 28, (1.45, -1.1), D(18), high=.35, roll_off=D(18), arc=.05)
    left.step(46, 49, 58, 60, (1.1, .15), D(6), high=.3, roll_off=D(16), arc=0)
    hit = 31
    c.strike = list(range(hit - 6, hit + 8))
    c.hits = [(hit, .5)]
    c['hips'] = Curve([(0, (.03, 0, ZS)), (10, (.15, .1, ZS - .2)), (24, (.3, -.5, ZS - 1.05)), (hit, (.15, -.8, ZS - 1.3)),
                       (hit + 6, (-.15, -.75, ZS - 1.25)), (41, (-.25, -.6, ZS - 1.0)), (50, (-.05, -.2, ZS - .3)),
                       (58, (.03, -.02, ZS - .1)), (n, (.03, 0, ZS))])
    c['twist'] = Curve([(0, 0), (20, D(30)), (25, D(32)), (hit, D(0)), (hit + 5, D(-28)), (41, D(-36)), (52, D(-6)), (n, 0)])
    c['lean'] = Curve([(0, 0), (20, D(32)), (hit, D(50)), (41, D(44)), (52, D(8)), (n, 0)])
    c['roll'] = Curve([(0, D(.8)), (20, D(6)), (hit, 0), (41, D(-8)), (52, D(-1)), (n, D(.8))])
    c['chest'] = Curve([(0, (D(.8), D(.4), 0)), (20, (D(14), D(4), D(22))), (25, (D(16), D(4), D(24))), (hit, (D(22), 0, D(0))),
                        (hit + 5, (D(20), D(-4), D(-22))), (41, (D(16), D(-5), D(-30))), (52, (D(4), 0, D(-4))),
                        (n, (D(.8), D(.4), 0))])
    c['neck'] = Curve([(0, (D(.6), 0, D(-1.5))), (20, (D(-8), 0, D(-20))), (hit, (D(-14), 0, 0)), (41, (D(-8), 0, D(18))),
                       (54, (0, 0, D(2))), (n, (D(.6), 0, D(-1.5)))])
    c['clavR'] = Curve([(0, (0, 0)), (20, (D(-8), D(24))), (hit, (D(-10), D(20))), (41, (D(-2), D(-6))), (54, (0, 0)), (n, (0, 0))])
    c['clavL'] = Curve([(0, (0, 0)), (20, (D(4), D(-10))), (41, (D(2), D(12))), (54, (0, 0)), (n, (0, 0))])
    # the wrist's path: low across from his left, through the front at 31, out to his right
    arc = [(12, (-.6, -1.7, 1.6)), (20, (.9, -2.3, 1.4)), (25, (1.2, -3.0, SW_Z)), (28, (.7, -3.6, SW_Z)),
           (31, (-.35, -SW_R, SW_Z)), (34, (-1.3, -3.2, 1.5)), (37, (-1.9, -2.4, 2.0)), (41, (-2.2, -1.6, 2.6))]
    c['worldR'] = Curve([(0, 0), (8, 0), (20, 1), (42, 1), (60, 0), (n, 0)])
    c['handR'] = Curve([(0, (-2.6, .2, 3.8)), (8, (-1.0, -1.4, 2.6))] + arc + [(52, (-3.0, .2, 3.4))])
    c['poleR'] = Curve([(0, (-1, .7, -.1)), (20, (-.2, 1, .6)), (hit, (-1, .4, .5)), (41, (-1, -.4, .5)), (54, (-1, .7, -.1))])
    c['swingL'] = Curve([(0, 0), (20, D(-14)), (hit, D(8)), (41, D(18)), (54, D(-3)), (n, 0)])
    c['armout'] = Curve([(0, 0), (hit, D(4)), (41, D(10)), (56, 0), (n, 0)])
    c.marks = dict(hit=hit)
    return c


SW_R, SW_Z = 3.85, 1.2     # the right wrist's arc: radius about the root, height


def stamp():
    """Stamp (right): the weight onto the left leg, the right knee comes up to the chest by frame 22, arms out for
    balance; the foot slams at frame 29, the body drives down with it and holds the shock to 39; 25 frames back."""
    n = 64
    c = Clip('Stamp', n)
    rest_keys(c, 0, n)
    left, right = c.feet
    right.step(6, 10, 29, 31, (-1.05, -.85), D(-8), high=2.9, roll_off=D(20), roll_on=D(-4), arc=-.15)
    right.step(42, 45, 54, 56, (-1.1, .15), D(-6), high=.3, roll_off=D(14), arc=0)
    right.steps[0]['weight'] = .6
    hit = 29
    c.strike = list(range(hit - 6, hit + 4))
    c['hips'] = Curve([(0, (.03, 0, ZS)), (6, (.34, .05, ZS - .1)), (18, (.42, .12, ZS + .05)), (22, (.42, .12, ZS + .06), 'i'),
                       (hit, (.12, -.3, ZS - .55), 'o'), (hit + 4, (.1, -.32, ZS - .65)), (39, (.08, -.3, ZS - .6)),
                       (46, (.15, -.15, ZS - .3)), (56, (.03, 0, ZS - .1)), (n, (.03, 0, ZS))])
    c['lean'] = Curve([(0, 0), (18, D(-8)), (22, D(-8), 'i'), (hit, D(16), 'o'), (hit + 5, D(18)), (39, D(14)), (52, D(3)), (n, 0)])
    c['roll'] = Curve([(0, D(.8)), (16, D(-7)), (22, D(-6)), (hit, D(3)), (39, D(2)), (54, D(-1)), (n, D(.8))])
    c['twist'] = Curve([(0, 0), (18, D(6)), (hit, D(-4)), (44, D(1)), (n, 0)])
    c['chest'] = Curve([(0, (D(.8), D(.4), 0)), (18, (D(-8), D(3), D(4))), (23, (D(-8), D(3), D(4)), 'i'),
                        (hit, (D(14), D(-2), D(-3)), 'o'), (hit + 4, (D(18), D(-2), D(-3))), (39, (D(12), 0, 0)),
                        (52, (D(2), 0, 0)), (n, (D(.8), D(.4), 0))])
    c['neck'] = Curve([(0, (D(.6), 0, D(-1.5))), (18, (D(-4), 0, 0)), (hit + 2, (D(14), 0, 0)), (40, (D(10), 0, 0)),
                       (54, (0, 0, 0)), (n, (D(.6), 0, D(-1.5)))])
    c['armout'] = Curve([(0, 0), (16, D(34)), (24, D(38)), (hit, D(20)), (hit + 4, D(26)), (40, D(18)), (54, D(3)), (n, 0)])
    for k, sign in (('L', 1), ('R', -1)):
        c['swing' + k] = Curve([(0, 0), (16, D(12 * sign)), (hit, D(-6)), (hit + 8, D(4)), (46, D(-2)), (n, 0)])
        c['bend' + k] = Curve([(0, .15), (16, .3), (hit, .1), (40, .3), (n, .15)])
        c['clav' + k] = Curve([(0, (0, 0)), (16, (D(12), 0)), (hit, (D(-10), D(4))), (hit + 4, (D(-12), D(4))), (40, (D(-4), 0)),
                               (54, (0, 0)), (n, (0, 0))])
    c.marks = dict(hit=hit)
    return c


def flinch(side):
    """FlinchL/R: struck on that side, the chest and head snap away 7 degrees, that shoulder drops; back by frame 10.
    Frames 0 and 10 are IdleBreath's first pose (additive-friendly)."""
    s = 1 if side == 'L' else -1
    n = 10
    c = Clip('Flinch' + side, n)
    rest_keys(c, 0, n)
    base = idle()
    ch0, nk0, h0 = base['chest'](0), base['neck'](0), base['hips'](0)
    c['chest'] = Curve([(0, tuple(ch0)), (3, (ch0[0] - D(2), ch0[1] - s * D(7), ch0[2] - s * D(6))), (6, (ch0[0], ch0[1] - s * D(3), ch0[2] - s * D(2))),
                        (n, tuple(ch0))])
    c['neck'] = Curve([(0, tuple(nk0)), (4, (nk0[0] - D(3), nk0[1] - s * D(4), nk0[2] - s * D(8))), (7, (nk0[0], nk0[1], nk0[2] - s * D(3))),
                       (n, tuple(nk0))])
    c['clav' + side] = Curve([(0, (0, 0)), (3, (D(-8), D(-3))), (6, (D(-4), 0)), (n, (0, 0))])
    c['hips'] = Curve([(0, tuple(h0)), (3, (h0[0] - s * .06, h0[1] + .03, h0[2] - .04)), (n, tuple(h0))])
    c.strike = list(range(0, n + 1))
    return c


def backhand():
    """Backhand (right arm only, for after the left arm is lost): the right fist cocked high to his right, the chest
    turned away; in the last 14 frames of the 36-frame wind-up a 3 m step in with the left foot, and the swing from his
    right to his left at frame 36, at a metre's height; the right foot comes up; 25 frames of recovery (he ends 3 m on)."""
    n = 61
    c = Clip('Backhand', n)
    rest_keys(c, 0)
    left, right = c.feet
    left.step(22, 24, 34, 36, (1.25, -2.85), D(12), high=.45, roll_off=D(22), arc=.05)
    right.step(40, 43, 54, 56, (-1.1, -2.85), D(-6), high=.35, roll_off=D(20), arc=0)
    hit = 36
    c.strike = list(range(hit - 5, hit + 5))
    c.hits = [(hit, .6)]
    c['hips'] = Curve([(0, (.03, 0, ZS)), (10, (-.25, .2, ZS - .05)), (22, (-.3, .25, ZS - .06), 'i'), (hit, (.25, -2.1, ZS - .4), 'o'),
                       (hit + 5, (.2, -2.3, ZS - .45)), (48, (.0, -2.6, ZS - .25)), (56, (.0, -2.85, ZS - .1)), (n, (.03, -2.85, ZS))])
    c['twist'] = Curve([(0, 0), (20, D(-32)), (24, D(-33), 'i'), (hit, D(18), 'o'), (hit + 5, D(30)), (50, D(4)), (n, 0)])
    c['lean'] = Curve([(0, 0), (20, D(-4)), (hit, D(14)), (50, D(4)), (n, 0)])
    c['roll'] = Curve([(0, D(.8)), (20, D(-5)), (hit, D(4)), (50, D(-1)), (n, D(.8))])
    c['chest'] = Curve([(0, (D(.8), D(.4), 0)), (20, (D(-4), D(-3), D(-24))), (25, (D(-4), D(-3), D(-25)), 'i'),
                        (hit, (D(8), D(3), D(16)), 'o'), (hit + 5, (D(10), D(3), D(28))), (50, (D(2), 0, D(2))), (n, (D(.8), D(.4), 0))])
    c['neck'] = Curve([(0, (D(.6), 0, D(-1.5))), (20, (D(-2), 0, D(28))), (hit, (D(-4), 0, D(-12))), (50, (0, 0, D(-4))),
                       (n, (D(.6), 0, D(-1.5)))])
    c['clavR'] = Curve([(0, (0, 0)), (20, (D(14), D(-16))), (25, (D(14), D(-17)), 'i'), (hit, (D(-2), D(22)), 'o'),
                        (hit + 5, (D(-3), D(30))), (50, (0, D(2))), (n, (0, 0))])
    c['worldR'] = Curve([(0, 0), (6, 0), (16, 1), (hit + 6, 1), (58, 0), (n, 0)])
    c['handR'] = Curve([(0, (-2.6, .2, 3.8)), (16, (-3.0, .9, 5.8)), (22, (-3.1, 1.0, 6.0)), (26, (-3.1, .7, 5.7), 'i'),
                        (hit - 3, (-2.3, -2.2, 2.6)), (hit, (-.4, -3.9, 2.0)), (hit + 4, (.9, -3.6, 2.2), 'o'),
                        (hit + 9, (.6, -3.2, 2.9)), (56, (-2.4, -2.6, 3.6))])
    c['poleR'] = Curve([(0, (-1, .7, -.1)), (16, (-1, .3, -.6)), (hit, (-.5, 1, -.2)), (56, (-1, .7, -.1))])
    c['swingL'] = Curve([(0, 0), (20, D(10)), (hit, D(-10)), (50, D(2)), (n, 0)])
    c.marks = dict(hit=hit)
    return c


def throw(twice=False, one=False):
    """Throw (right): scoop a block out of the floor in front (0-12), haul it behind the head (12-24), release at frame
    24 with the hips driving and the chest whipping after; ThrowTwice tears a second and lets it go 15 frames later;
    ThrowOne keeps the lost left arm's stump still. 25 frames of recovery."""
    rel = [24, 39] if twice else [24]
    n = rel[-1] + 30
    c = Clip('ThrowTwice' if twice else ('ThrowOne' if one else 'Throw'), n)
    rest_keys(c, 0, n)
    left, right = c.feet
    left.step(14, 16, 23, 25, (1.2, -.95), D(10), high=.3, roll_off=D(16), arc=.05)
    left.step(n - 22, n - 19, n - 10, n - 8, (1.1, .15), D(6), high=.25, roll_off=D(14), arc=0)
    c.strike = [t for r in rel for t in range(r - 3, r + 8)]      # the late arms whip after each release
    c.hits = [(2 + 0, .3)] + [(r, .4) for r in rel]
    hips = [(0, (.03, 0, ZS)), (8, (-.15, -.35, ZS - 1.35)), (12, (-.2, -.3, ZS - 1.38)), (16, (-.26, -.05, ZS - .75)), (20, (-.3, .25, ZS - .15)),
            (24, (.1, -.6, ZS - .3)), (28, (.12, -.7, ZS - .35))]
    lean = [(0, 0), (8, D(48)), (12, D(48)), (16, D(24)), (20, D(-6)), (24, D(16)), (28, D(18))]
    chest = [(0, (D(.8), D(.4), 0)), (8, (D(18), 0, D(-10))), (12, (D(20), 0, D(-12))), (20, (D(-14), D(-3), D(-22))),
             (24, (D(12), D(3), D(18))), (28, (D(14), D(3), D(22)))]
    hand = [(0, (-3.5, -.5, 3.9)), (8, (-1.1, -2.3, 2.0)), (12, (-1.1, -2.2, 2.1)), (18, (-1.6, .3, 6.4)), (21, (-1.6, 1.0, 7.3)),
            (24, (-.6, -2.6, 6.2)), (28, (-.3, -3.4, 4.2))]
    twist = [(0, 0), (12, D(-10)), (20, D(-30)), (24, D(18)), (28, D(22))]
    if twice:
        # the left hand tore a block out too: it hauls it up behind the left ear while the right throws, and lets it go
        hips += [(31, (.1, -.2, ZS - .15)), (35, (.25, .15, ZS - .1)), (39, (-.1, -.7, ZS - .3)), (43, (-.12, -.8, ZS - .35))]
        lean += [(31, D(4)), (35, D(-6)), (39, D(16)), (43, D(18))]
        chest += [(31, (D(-6), D(2), D(12))), (35, (D(-12), D(3), D(20))), (39, (D(12), D(-3), D(-18))), (43, (D(14), D(-3), D(-22)))]
        hand += [(31, (-2.4, -1.4, 3.6)), (39, (-2.8, -.6, 3.8)), (43, (-3.0, -.5, 3.8))]
        twist += [(31, D(10)), (35, D(28)), (39, D(-18)), (43, D(-22))]
    last = rel[-1]
    hips += [(last + 14, (.0, -.4, ZS - .2)), (n - 8, (.03, -.05, ZS - .1)), (n, (.03, 0, ZS))]
    lean += [(last + 14, D(6)), (n, 0)]
    chest += [(last + 14, (D(3), 0, D(4))), (n, (D(.8), D(.4), 0))]
    hand += [(last + 16, (-2.4, -1.2, 3.4)), (n, (-2.6, .2, 3.8))]
    twist += [(last + 14, D(4)), (n, 0)]
    c['hips'], c['lean'], c['chest'], c['twist'] = Curve(hips), Curve(lean), Curve(chest), Curve(twist)
    c['handR'] = Curve(hand)
    c['worldR'] = Curve([(0, 0), (8, 1), (rel[0] + 10, 1), (rel[0] + 24, 0), (n, 0)])
    c['poleR'] = Curve([(0, (-1, .7, -.1)), (6, (-1, .5, .3)), (18, (-1, -.6, .4)), (24, (-.8, .3, -.4)), (last + 14, (-1, .7, -.1))])
    c['clavR'] = Curve([(0, (0, 0)), (6, (D(-10), D(14))), (20, (D(16), D(-14))), (24, (D(-2), D(22)))] +
                       ([(31, (D(-2), D(6))), (39, (D(4), D(-6)))] if twice else []) +
                       [(last + 14, (0, D(2))), (n, (0, 0))])
    c['neck'] = Curve([(0, (D(.6), 0, D(-1.5))), (6, (D(10), 0, 0)), (20, (D(-6), 0, D(12))), (24, (D(-4), 0, D(-8))),
                       (last + 14, (0, 0, 0)), (n, (D(.6), 0, D(-1.5)))])
    if twice:
        c['worldL'] = Curve([(0, 0), (8, 1), (49, 1), (62, 0), (n, 0)])
        c['handL'] = Curve([(0, (3.5, -.5, 3.9)), (8, (.5, -2.4, 2.0)), (12, (.4, -2.3, 2.1)), (20, (1.8, .2, 6.0)), (26, (1.7, 1.0, 7.0)),
                            (33, (1.6, 1.0, 7.2)), (36, (1.5, .9, 7.1)), (39, (.6, -2.6, 6.2)), (43, (.3, -3.4, 4.2)), (55, (2.6, -1.2, 3.6))])
        c['poleL'] = Curve([(0, (1, .7, -.1)), (8, (1, .5, .3)), (20, (1, -.6, .4)), (39, (.8, .3, -.4)), (55, (1, .7, -.1))])
        c['clavL'] = Curve([(0, (0, 0)), (8, (D(-10), D(14))), (26, (D(16), D(-14))), (36, (D(16), D(-14))), (39, (D(-2), D(22))),
                            (55, (0, D(2))), (n, (0, 0))])
    elif not one:
        c['worldL'] = Curve([(0, 0), (8, 1), (12, 1), (30, 0), (n, 0)])     # the left hand helps tear the block out
        c['handL'] = Curve([(0, (3.5, -.5, 3.9)), (8, (.5, -2.4, 2.0)), (12, (.4, -2.3, 2.1)), (22, (2.6, -.8, 4.2)), (30, (3.4, -.5, 3.9))])
        c['swingL'] = Curve([(0, 0), (20, D(10)), (24, D(-12)), (last + 10, D(4)), (n, 0)])
    else:
        c['swingL'] = const(0)
        c['bendL'] = const(.1)
    c.marks = dict(hit=rel[0], releases=rel)
    return c


def stamp_one():
    """StampOne: the stamp with the left arm lost: only the right arm goes out for balance, the stump stays still."""
    c = stamp()
    c.name = 'StampOne'
    c['swingL'], c['bendL'] = const(0), const(.1)
    c['clavL'] = Curve([(0, (0, 0)), (29, (D(-4), 0)), (40, (D(-2), 0)), (64, (0, 0))])
    c['armout'] = Curve([(0, 0), (16, D(20)), (24, D(24)), (29, D(14)), (40, D(12)), (54, D(2)), (64, 0)])
    return c


def caught():
    """Caught (72 frames): the right fist drives down 0-27 and stops dead at 27 on the Keeper's braced spear (a jolt back
    up the arm), pushes 27-48, is shoved back 48-55, steps back and recovers 55-72."""
    n = 72
    c = Clip('Caught', n)
    rest_keys(c, 0)
    left, right = c.feet
    left.step(8, 10, 20, 22, (1.2, -1.2), D(10), high=.3, roll_off=D(16), arc=.05)
    left.step(54, 56, 64, 66, (1.15, .2), D(6), high=.3, roll_off=D(16), arc=0)
    right.step(58, 60, 69, 71, (-1.1, .3), D(-6), high=.25, roll_off=D(14), arc=0)
    hit = 27
    c.strike = list(range(hit - 2, hit + 4)) + list(range(47, 56))
    c.hits = [(hit, 1.0), (48, .6)]
    c['hips'] = Curve([(0, (.03, 0, ZS)), (12, (-.1, .1, ZS + .05)), (22, (.05, -.6, ZS - .25)), (hit, (.1, -.85, ZS - .35)),
                       (hit + 3, (.08, -.8, ZS - .3)), (40, (.1, -.95, ZS - .45)), (48, (.1, -1.0, ZS - .5)),
                       (55, (-.05, -.2, ZS - .2)), (62, (-.05, .2, ZS - .15)), (n, (.03, .15, ZS))])
    c['lean'] = Curve([(0, 0), (12, D(-6)), (hit, D(22)), (hit + 3, D(17)), (48, D(26)), (55, D(-8)), (64, D(2)), (n, 0)])
    c['twist'] = Curve([(0, 0), (12, D(-14)), (hit, D(10)), (48, D(12)), (55, D(-6)), (n, 0)])
    c['chest'] = Curve([(0, (D(.8), D(.4), 0)), (12, (D(-14), D(-2), D(-12))), (hit, (D(18), D(2), D(10))),
                        (hit + 3, (D(10), D(2), D(8))), (48, (D(22), D(1), D(10))), (55, (D(-12), D(-3), D(-6))),
                        (64, (D(3), 0, 0)), (n, (D(.8), D(.4), 0))])
    c['neck'] = Curve([(0, (D(.6), 0, D(-1.5))), (12, (D(-8), 0, 0)), (hit, (D(16), 0, 0)), (48, (D(18), 0, 0)),
                       (55, (D(-12), 0, 0)), (66, (D(2), 0, 0)), (n, (D(.6), 0, D(-1.5)))])
    stop = (-.6, -3.3, 2.6)
    c['worldR'] = Curve([(0, 0), (2, 0), (14, 1), (50, 1), (64, 0), (n, 0)])
    c['handR'] = Curve([(0, (-3.5, -.5, 3.9)), (12, (-1.7, .5, 8.0)), (16, (-1.6, .3, 8.1), 'i'), (hit, stop, 'h'),
                        (hit + 2, (stop[0], stop[1] + .05, stop[2] + .25)), (hit + 5, stop), (48, (stop[0], stop[1] + .1, stop[2] - .1)),
                        (52, (-1.6, -1.6, 6.0)), (58, (-2.6, -.2, 5.0))])
    c['poleR'] = Curve([(0, (-1, .7, -.1)), (12, (-1, -.6, .3)), (hit, (-1, .4, .2)), (58, (-1, .7, -.1))])
    c['clavR'] = Curve([(0, (0, 0)), (12, (D(18), D(-6))), (hit, (D(-6), D(18))), (hit + 3, (D(4), D(10))), (48, (D(-8), D(20))),
                        (55, (D(12), D(-10))), (66, (0, 0)), (n, (0, 0))])
    c['swingL'] = Curve([(0, 0), (12, D(14)), (hit, D(-8)), (55, D(14)), (66, D(-3)), (n, 0)])
    c['armout'] = Curve([(0, 0), (50, 0), (59, D(14)), (68, D(3)), (n, 0)])
    c.marks = dict(hit=hit)
    return c


def stagger():
    """Stagger (90 frames, his own block came back and hit him): a big recoil back 0-15, two stumbling steps back,
    arms flailing for balance, a slow recovery to the stance by 90 (he ends about 1.6 m back)."""
    n = 90
    c = Clip('Stagger', n)
    rest_keys(c, 0)
    left, right = c.feet
    right.step(10, 13, 26, 29, (-1.25, 1.2), D(-14), high=.35, roll_off=D(18), arc=0)
    left.step(28, 31, 44, 47, (1.3, 1.75), D(16), high=.35, roll_off=D(18), arc=0)
    right.step(56, 59, 70, 73, (-1.1, 1.75), D(-6), high=.25, roll_off=D(14), arc=0)
    c.strike = list(range(0, 16))       # the recoil is the blow coming back
    c.hits = [(0, 1.0)]
    c['hips'] = Curve([(0, (.03, 0, ZS)), (6, (.05, .35, ZS - .1)), (15, (-.25, .85, ZS - .35)), (28, (.15, 1.35, ZS - .45)),
                       (44, (.3, 1.75, ZS - .3)), (58, (-.1, 1.7, ZS - .25)), (74, (.02, 1.62, ZS - .08)), (n, (.03, 1.6, ZS))])
    c['lean'] = Curve([(0, 0), (6, D(-16)), (15, D(-20)), (28, D(-6)), (44, D(10)), (58, D(4)), (74, D(-1)), (n, 0)])
    c['roll'] = Curve([(0, D(.8)), (8, D(6)), (22, D(-7)), (40, D(6)), (58, D(-3)), (74, D(1)), (n, D(.8))])
    c['twist'] = Curve([(0, 0), (8, D(10)), (22, D(-12)), (40, D(8)), (58, D(-3)), (n, 0)])
    c['chest'] = Curve([(0, (D(.8), D(.4), 0)), (5, (D(-18), D(6), D(10))), (15, (D(-22), D(-4), D(-6))), (28, (D(-6), D(6), D(8))),
                        (44, (D(12), D(-5), D(-6))), (58, (D(2), D(2), D(2))), (74, (D(-1), 0, 0)), (n, (D(.8), D(.4), 0))])
    c['neck'] = Curve([(0, (D(.6), 0, D(-1.5))), (6, (D(-16), 0, D(6))), (18, (D(-10), 0, D(-8))), (34, (D(4), 0, D(6))),
                       (50, (D(8), 0, D(-3))), (70, (0, 0, 0)), (n, (D(.6), 0, D(-1.5)))])
    c['armout'] = Curve([(0, 0), (6, D(28)), (15, D(36)), (30, D(20)), (44, D(30)), (60, D(8)), (78, D(1)), (n, 0)])
    for k, sign in (('L', 1), ('R', -1)):
        c['swing' + k] = Curve([(0, 0), (6, D(30)), (14, D(-18 + 8 * sign)), (24, D(26 * sign)), (36, D(-20 * sign)), (48, D(14)),
                                (62, D(-6)), (76, D(2)), (n, 0)])
        c['bend' + k] = Curve([(0, .15), (6, .5), (24, .3), (44, .5), (66, .2), (n, .15)])
        c['clav' + k] = Curve([(0, (0, 0)), (6, (D(16), D(-10))), (20, (D(6 * sign), D(6))), (40, (D(-6 * sign), D(-4))),
                               (60, (D(2), 0)), (n, (0, 0))])
    return c


KNEEL_HIPS = (.15, .5, 3.0)          # hips when down on the left knee (Blender: x his left, -y forward)
KNEEL_FIST = ((1.75, .35, 1.35), (-2.6, -.7, 1.3))      # wrists: the left hand holds the broken shin, the right arm braced
DOWN_LEAN, DOWN_CHEST = 6, -8


def down_pose(c, t, breathe=0.0):
    """Key the downed pose at frame t: the left knee and the right fist on the stone, the right arm braced straight,
    the left hand on the broken shin; the chest open to the front, the head up looking ahead; `breathe` 0..1."""
    x, y, z = KNEEL_HIPS
    c['kneedownL'].key(t, 1.0)
    c['hips'].key(t, (x, y, z - .06 * breathe))
    c['lean'].key(t, D(DOWN_LEAN))
    c['roll'].key(t, D(10))
    c['twist'].key(t, D(-6))
    c['chest'].key(t, (D(DOWN_CHEST - 3.5 * breathe), D(-2), D(-4)))     # chest up and open
    c['neck'].key(t, (D(-12 + 2 * breathe), 0, D(-2)))                     # head up, on the Keeper
    c['poleR'].key(t, (-1, .5, 0))
    c['poleL'].key(t, (1, -.2, -.6))
    c['worldR'].key(t, 1)
    c['handR'].key(t, KNEEL_FIST[1])
    c['worldL'].key(t, .9)
    c['handL'].key(t, KNEEL_FIST[0])
    c['clavR'].key(t, (D(-14 + 4 * breathe), D(2)))
    c['clavL'].key(t, (D(2 + 4 * breathe), D(-4)))


def knee_crash():
    """KneeCrashL (56 frames): the left leg gives way first (0-8), a beat of disbelief, the head down at the leg and up
    again (8-18), then the weight falls onto the knee (18-30, the dust frame 30), the right hand catches late (37),
    and he settles heavy into the downed pose."""
    n = 56
    c = Clip('KneeCrashL', n)
    rest_keys(c, 0)
    left, right = c.feet
    left.step(1, 3, 8, 10, (1.15, .8), D(8), high=.06, roll_off=D(14), roll_on=D(20), arc=0, keep=D(20))      # the leg gives
    left.step(17, 19, 28, 30, (1.2, 2.7), D(10), high=.15, roll_off=D(30), roll_on=D(45), arc=0, keep=D(50))  # the shin lies back
    left.steps[1]['weight'] = 1.0
    right.step(12, 15, 25, 27, (-1.25, -.9), D(-10), high=.3, roll_off=D(16), arc=0)
    c.strike = list(range(2, 10)) + list(range(26, 40))
    c.hits = [(30, 1.0), (37, .6)]
    c['kneedownL'].key(2, 0).key(9, .5).key(18, .5).key(28, 1.0)
    c['hips'].key(3, (.12, .02, ZS - .1)).key(9, (.34, .25, ZS - .7)).key(18, (.32, .3, ZS - .75))
    c['hips'].key(26, (.2, .45, 3.3), 'i').key(30, (.15, .5, 2.72), 'o').key(34, (.15, .5, 2.82))
    c['lean'].key(9, D(14)).key(18, D(16)).key(30, D(22)).key(40, D(10))
    c['roll'].key(9, D(-8)).key(18, D(-7)).key(30, D(4)).key(40, D(8))
    c['twist'].key(9, D(6)).key(18, D(8)).key(30, D(-4))
    c['chest'].key(9, (D(10), D(-4), D(4))).key(18, (D(14), D(-3), D(6))).key(30, (D(18), D(2), D(-2))).key(40, (D(-2), D(-2), D(-4)))
    c['neck'].key(6, (D(10), 0, D(6))).key(12, (D(26), 0, D(16))).key(17, (D(24), 0, D(14))).key(21, (D(-10), 0, 0)).key(31, (D(14), 0, 0)).key(40, (D(-6), 0, 0))
    c['swingL'].key(9, D(16)).key(20, D(-6)).key(30, D(20))
    c['swingR'].key(9, D(-10)).key(20, D(8)).key(28, D(26))
    c['armout'].key(9, D(14)).key(20, D(10)).key(30, D(22)).key(40, 0)
    c['worldR'].key(29, 0).key(36, 1)
    c['handR'].key(29, (-3.0, -1.6, 3.2)).key(37, KNEEL_FIST[1], 'h')
    c['worldL'].key(36, 0).key(48, .9)
    c['handL'].key(36, (2.6, .2, 3.4))
    down_pose(c, 46)
    c['hips'].key(40, (KNEEL_HIPS[0], KNEEL_HIPS[1] + .02, KNEEL_HIPS[2] + .05))
    down_pose(c, n, .5)
    c.marks = dict(hit=30, catch=37)
    return c


def downed_breath():
    """DownedBreath: 60 frames in the downed pose, a slow heavy breath; cyclic."""
    n = 60
    c = Clip('DownedBreathL', n, cyclic=True)
    left, right = c.feet
    left.at, left.yaw, left.roll0 = Vector((1.2, 2.7, 0)), D(10), D(50)
    right.at, right.yaw = Vector((-1.25, -.9, 0)), D(-10)
    for o in (-n, 0, n):
        down_pose(c, o + 0, .5)
        down_pose(c, o + 26, 1.0)
        down_pose(c, o + 44, 0.0)
    return c


def rise():
    """RiseL: from the downed pose: push up on both fists, get the right (good) leg under, stand crooked over the
    broken left leg by frame 30."""
    n = 30
    c = Clip('RiseL', n)
    left, right = c.feet
    left.at, left.yaw, left.roll0 = Vector((1.2, 2.7, 0)), D(10), D(50)
    right.at, right.yaw = Vector((-1.25, -.9, 0)), D(-10)
    right.step(4, 6, 14, 16, (-1.15, .05), D(-6), high=.35, roll_off=D(16), arc=0)
    left.step(14, 17, 26, 28, (1.25, .35), D(10), high=.2, roll_off=D(30), roll_on=D(-2), arc=0)
    down_pose(c, 0)
    c['kneedownL'].key(10, 1.0).key(18, 0)
    c['hips'].key(6, (.15, .3, 2.75)).key(16, (-.2, .2, 3.6)).key(24, (-.35, .15, ZS - .35)).key(n, (-.32, .1, ZS - .3))
    c['lean'].key(8, D(34)).key(18, D(16)).key(n, D(8))
    c['roll'].key(10, D(-8)).key(20, D(-10)).key(n, D(-9))
    c['chest'].key(8, (D(18), D(2), D(-2))).key(18, (D(8), D(-3), D(4))).key(n, (D(4), D(-3), D(3)))
    c['neck'].key(12, (D(-8), 0, 0)).key(n, (D(-2), 0, 0))
    for k, sign in (('L', 1), ('R', -1)):
        c['world' + k].key(8, 1).key(26, 0)
        c['hand' + k].key(8, KNEEL_FIST[0 if k == 'L' else 1]).key(18, (sign * 2.4, -1.6, 3.0))
        c['clav' + k].key(8, (D(14), D(8))).key(18, (D(2), 0)).key(n, (D(-2 * sign), 0))
        c['swing' + k].key(18, D(-8)).key(n, D(2))
    c.strike = list(range(0, 10))
    return c


def collapse():
    """Collapse (207 frames, the end): down on the knee and breathing to 114, then he topples forward and to his left
    (114-159), hits the stone at 159, settles to 180, still to 207."""
    n = 207
    c = Clip('Collapse', n)
    left, right = c.feet
    left.at, left.yaw, left.roll0 = Vector((1.2, 2.7, 0)), D(10), D(50)
    right.at, right.yaw = Vector((-1.25, -.9, 0)), D(-10)
    for t, b in ((0, 0), (28, 1), (56, 0), (84, 1), (114, 0)):
        down_pose(c, t, b)
    c['hips'].key(134, (.5, .2, 2.3)).key(150, (1.1, -.4, 1.6), 'i').key(159, (1.5, -.8, 1.25), 'o').key(166, (1.55, -.85, 1.3)).key(180, (1.55, -.85, 1.25))
    c['lean'].key(134, D(36)).key(150, D(55), 'i').key(159, D(72), 'o').key(166, D(70)).key(180, D(72))
    c['roll'].key(134, D(8)).key(150, D(24), 'i').key(159, D(42), 'o').key(166, D(39)).key(180, D(41))
    c['chest'].key(134, (D(16), D(2), 0)).key(150, (D(20), D(4), 0), 'i').key(159, (D(14), D(6), 0), 'o').key(166, (D(18), D(5), 0)).key(180, (D(16), D(5), 0))
    c['neck'].key(134, (D(-6), 0, 0)).key(159, (D(10), D(-10), D(-20))).key(180, (D(14), D(-12), D(-24)))
    for k, sign in (('L', 1), ('R', -1)):
        c['world' + k].key(120, 1).key(140, 0)
        c['swing' + k].key(140, D(30)).key(159, D(60 if k == 'L' else 20)).key(180, D(62 if k == 'L' else 18))
        c['bend' + k].key(140, .3).key(159, .6).key(180, .6)
        c['armout'].key(140, D(10)).key(159, D(30)).key(180, D(32))
    c.strike = list(range(150, 170))
    c.hits = [(159, 1.0)]
    c.marks = dict(hit=159)
    return c


def charge():
    """Charge: 52 frames of wind-up: he lowers and digs in (0-18), then three running strides (18-52) and a leap from
    the left foot (lift 60), airborne, both feet land together at frame 86 at the end of the travel (18 m, the game
    scales it), a landing crouch, 30 frames of recovery to the stance."""
    n = 116
    c = Clip('Charge', n)
    rest_keys(c, 0)
    left, right = c.feet
    left.step(16, 19, 29, 31, (1.15, -3.2), D(6), high=.6, roll_off=D(30), arc=.05)
    right.step(28, 31, 41, 43, (-1.15, -7.4), D(-6), high=.7, roll_off=D(32), arc=.05)
    left.step(40, 43, 52, 54, (1.15, -11.6), D(6), high=.7, roll_off=D(32), arc=.05)
    right.step(50, 54, 86, 89, (-1.15, -17.85), D(-6), high=1.6, roll_off=D(36), roll_on=D(-6), arc=0)
    left.step(58, 62, 86, 89, (1.15, -17.85), D(6), high=1.5, roll_off=D(40), roll_on=D(-6), arc=0)
    right.steps[-1]['weight'] = left.steps[-1]['weight'] = 1.0
    hit = 86
    c.strike = list(range(hit - 3, hit + 9))
    c.hits = [(hit, .6)]
    c['hips'] = Curve([(0, (.03, 0, ZS)), (10, (-.15, .25, ZS - .45)), (18, (-.2, .1, ZS - .5)), (30, (.15, -2.2, ZS - .45)),
                       (42, (-.15, -6.0, ZS - .35)), (54, (.1, -10.4, ZS - .3)), (62, (.05, -12.5, ZS + .2)),
                       (72, (0, -14.9, ZS + 1.1)), (80, (0, -16.6, ZS + .5)), (hit, (0, -17.5, ZS - .5)), (hit + 5, (0, -17.65, ZS - 1.05)),
                       (hit + 12, (0, -17.7, ZS - .8)), (104, (0, -17.7, ZS - .15)), (n, (0, -17.7, ZS))])
    c['lean'] = Curve([(0, 0), (10, D(14)), (18, D(18)), (30, D(20)), (54, D(22)), (62, D(10)), (74, D(4)), (hit, D(16)),
                       (hit + 5, D(26)), (104, D(6)), (n, 0)])
    c['roll'] = Curve([(0, D(.8)), (30, D(-4)), (42, D(4)), (54, D(-4)), (70, 0), (hit + 6, D(1)), (n, D(.8))])
    c['twist'] = Curve([(0, 0), (30, D(8)), (42, D(-8)), (54, D(8)), (70, 0), (n, 0)])
    c['chest'] = Curve([(0, (D(.8), D(.4), 0)), (18, (D(12), 0, 0)), (30, (D(10), D(-2), D(-10))), (42, (D(10), D(2), D(10))),
                        (54, (D(10), D(-2), D(-10))), (64, (D(-6), 0, 0)), (hit, (D(10), 0, 0)), (hit + 5, (D(18), 0, 0)),
                        (104, (D(3), 0, 0)), (n, (D(.8), D(.4), 0))])
    c['neck'] = Curve([(0, (D(.6), 0, D(-1.5))), (18, (D(-14), 0, 0)), (60, (D(-12), 0, 0)), (hit + 4, (D(4), 0, 0)),
                       (104, (0, 0, 0)), (n, (D(.6), 0, D(-1.5)))])
    c['swingL'] = Curve([(0, 0), (18, D(-10)), (30, D(-30)), (42, D(30)), (54, D(-28)), (66, D(40)), (hit, D(20)),
                         (hit + 6, D(28)), (104, D(2)), (n, 0)])
    c['swingR'] = Curve([(0, 0), (18, D(-10)), (30, D(30)), (42, D(-30)), (54, D(28)), (66, D(40)), (hit, D(20)),
                         (hit + 6, D(28)), (104, D(2)), (n, 0)])
    c['armout'] = Curve([(0, 0), (18, D(6)), (60, D(10)), (72, D(26)), (hit, D(18)), (hit + 6, D(22)), (104, D(3)), (n, 0)])
    for k in ('L', 'R'):
        c['bend' + k] = Curve([(0, .15), (30, .45), (60, .4), (hit, .3), (104, .15)])
    c.marks = dict(hit=hit, travel=17.7)
    return c


LIMP = 4.2      # metres a limp cycle (66 frames): 1.9 m/s, 0.7 of the walk


def limp(cycles=3):
    """LimpLoopL (left shin broken): one cycle of 66 frames, cut from the middle of three. The broken left foot comes
    up on its toe and swings low (4-30), touches down toe first half a metre short and drags the rest on the toe
    (30-40), then takes the weight: a hard dip while the good right foot takes a short quick step (44-60) and plants
    firm. While the bad leg swings the whole body leans 12 degrees over the good leg; the arm on the bad side hangs
    and swings little."""
    n = 66 * cycles
    c = Clip('LimpLoopL', n)
    left, right = c.feet
    left.at, right.at = Vector((1.1, Y0, 0)), Vector((-1.1, Y0 - LIMP / 2, 0))
    hips, lean, roll, twist, chest = c['hips'], c['lean'], c['roll'], c['twist'], c['chest']
    for k in range(cycles + 1):
        o, d = 66 * k, -LIMP * k
        if k < cycles:
            left.step(o + 4, o + 8, o + 30, o + 31, (1.1, Y0 + d - LIMP + DRAG), D(14), high=.1, roll_off=D(26),
                      roll_on=D(24), arc=.6, keep=D(24))      # stiff, swung out wide, low
            left.step(o + 31, o + 31.5, o + 40, o + 43, (1.1, Y0 + d - LIMP), D(14), high=0, roll_off=D(24), roll_on=D(10), arc=0)
            right.step(o + 43, o + 45, o + 60, o + 63, (-1.1, Y0 + d - LIMP * 1.5), D(-6), high=.4, roll_off=D(26), arc=.05)
        for t, x, f, z in ((0, -.05, -1.25, -.22), (10, -.3, -1.55, -.16), (24, -.36, -1.95, -.12), (40, -.2, -2.6, -.15),
                           (45, .12, -3.1, -.38), (50, .22, -3.75, -.6), (56, .16, -4.4, -.42), (62, .02, -5.1, -.26),
                           (66, -.05, -5.45, -.22)):
            hips.key(o + t, (x, f + d, ZS + z))
        roll.key(o + 6, D(4)).key(o + 22, D(11)).key(o + 38, D(7)).key(o + 50, D(-9)).key(o + 60, D(0))
        lean.key(o + 10, D(8)).key(o + 30, D(10)).key(o + 50, D(24)).key(o + 60, D(11))
        # on the bad leg's plant the bad side dips and that fist touches the stone for support
        c['worldL'].key(o + 39, 0).key(o + 48, 1).key(o + 53, 1).key(o + 63, 0)
        c['handL'].key(o + 48, (1.9, -3.75 + d - 1.4, 1.4)).key(o + 53, (1.9, -3.75 + d - 1.4, 1.4))
        twist.key(o + 20, D(-6)).key(o + 52, D(5))
        chest.key(o + 22, (D(6), D(5), D(4))).key(o + 52, (D(10), D(-3), D(-5)))
        c['neck'].key(o + 22, (D(-2), D(-5), D(-3))).key(o + 54, (D(4), D(2), D(3)))
        c['swingL'].key(o + 22, D(-3)).key(o + 52, D(5))
        c['bendL'].key(o + 22, .05).key(o + 52, .08)
        c['swingR'].key(o + 22, D(16)).key(o + 54, D(-14))
        c['clavL'].key(o + 14, (D(-2), D(-2))).key(o + 50, (D(-12), D(6))).key(o + 58, (D(-4), D(2)))
        c['clavR'].key(o + 16, (D(-2), D(4))).key(o + 56, (D(2), D(-4)))
    c.head_follow, c.arm_lag = .12, 6
    c.drag = 'Left'
    return c


DRAG = .5      # how far the broken foot slides on its toe before it takes the weight


def mirrored(clip, name):
    """The clip seen in a mirror (left and right swapped): Turn90R from Turn90L."""
    m = Clip(name, clip.length, clip.cyclic)
    m.strike, m.head_follow, m.arm_lag, m.hits = clip.strike, clip.head_follow, clip.arm_lag, clip.hits
    m.look, m.lock = clip.look, clip.lock
    m['armout'] = c['armout'] if 'armout' in (c := clip.c) else const(0)
    flip = lambda cur, f: Curve([(t, f(v if len(v) > 1 else v[0]), mode) for t, v, mode in cur.k])
    c = clip.c
    m['hips'] = flip(c['hips'], lambda v: (-v[0], v[1], v[2]))
    for k in ('yaw', 'roll', 'twist'):
        m[k] = flip(c[k], lambda v: -v)
    m['lean'] = c['lean']
    m['chest'] = flip(c['chest'], lambda v: (v[0], -v[1], -v[2]))
    m['neck'] = flip(c['neck'], lambda v: (v[0], -v[1], -v[2]))
    for a, b in (('L', 'R'), ('R', 'L')):
        m['clav' + a] = c['clav' + b]
        for k in ('swing', 'bend', 'world', 'wrist', 'kneedown'):
            m[k + a] = c[k + b]
        m['hand' + a] = flip(c['hand' + b], lambda v: (-v[0], v[1], v[2]))
        m['pole' + a] = flip(c['pole' + b], lambda v: (-v[0], v[1], v[2]))
    for i in range(2):
        src = clip.feet[1 - i]
        f = Foot((-src.at.x, src.at.y), -src.yaw, 1 if i == 0 else -1)
        f.roll0 = src.roll0
        for s in src.steps:
            f.steps.append(dict(s, p0=Vector((-s['p0'].x, s['p0'].y, 0)), p1=Vector((-s['p1'].x, s['p1'].y, 0)),
                                y0=-s['y0'], y1=-s['y1']))
        m.feet[i] = f
    return m


def idle():
    """IdleBreath: four seconds of a slow breath and a slow shift of the weight, never symmetric; cyclic."""
    n = 120
    c = Clip('IdleBreath', n, cyclic=True)
    hips, chest = c['hips'], c['chest']
    for o in (-n, 0, n):
        hips.key(o + 0, (.03, 0, ZS)).key(o + 38, (-.02, -.01, ZS - .04)).key(o + 70, (-.06, .01, ZS - .025)).key(o + 100, (.0, .0, ZS + .005))
        chest.key(o + 4, (D(.8), D(.4), 0)).key(o + 44, (D(-1.6), D(-.3), D(.6))).key(o + 96, (D(.6), D(.5), D(-.4)))
        c['roll'].key(o + 0, D(.8)).key(o + 70, D(-1.2))
        c['twist'].key(o + 20, D(.6)).key(o + 80, D(-.8))
        c['neck'].key(o + 10, (D(.6), 0, D(-1.5))).key(o + 60, (D(-1.2), 0, D(1.8))).key(o + 104, (D(.4), 0, D(-.5)))
        c['clavL'].key(o + 8, (0, 0)).key(o + 48, (D(2.5), 0))
        c['clavR'].key(o + 10, (0, 0)).key(o + 52, (D(2.2), 0))
        c['swingL'].key(o + 14, D(-.5)).key(o + 74, D(1.5))
        c['swingR'].key(o + 30, D(1.2)).key(o + 90, D(-1))
    return c


# ---------------------------------------------------------------- bake, check, export
def bake(solver, clip, frames):
    """Pose of every frame; the hips come down where a leg would straighten (smoothed, so it never pops). The guard is
    worked out over the whole take, so a clip cut from it (the loop) stays cyclic."""
    span = list(range(0, clip.length + 1))
    need = [solver.reach_drop(clip, t) for t in span]
    # Wide and soft: the largest need within eight frames, then a box blur.
    wide = [max(need[max(0, i - 8):i + 9]) for i in range(len(need))]
    soft = wide
    for _ in range(3):      # three box blurs: a bell, so the hips ease into and out of the guard
        soft = [sum(soft[max(0, i - 5):i + 6]) / len(soft[max(0, i - 5):i + 6]) for i in range(len(soft))]
    drop = [soft[t] for t in frames]
    poses, infos = [], []
    for t, d in zip(frames, drop):
        M, info = solver.solve(clip, t, d)
        poses.append(M)
        info['drop'] = d
        infos.append(info)
    return poses, infos


def check(solver, clip, poses, infos, frames):
    """Foot slip of planted feet, leg reach, the largest change of speed per frame outside the strike."""
    out = {}
    slip, by_foot = 0.0, {}
    for i, side in enumerate(('Left', 'Right')):
        f = solver.foot[side]
        span_start = {}
        before = slip
        slip = 0.0
        for j, (t, M) in enumerate(zip(frames, poses)):
            g, yaw, roll, carry = clip.feet[i](t)
            foot = M[P + side + 'Foot']
            R = foot.to_3x3() @ solver.footR[side].transposed()      # the foot's turn from rest
            pts = {}
            for nm in ('ball', 'heel'):
                rest = f['g'] + f[nm]
                ank_rest = f['g'] + f['ankle']
                pts[nm] = foot.translation + R @ (rest - ank_rest)
            for nm, p in pts.items():
                if p.z < .02:
                    if nm not in span_start:
                        span_start[nm] = p.copy()
                    d = Vector((p.x - span_start[nm].x, p.y - span_start[nm].y)).length
                    slip = max(slip, d)
                else:
                    span_start.pop(nm, None)
        by_foot[side] = round(slip * 100, 2)
        slip = max(slip, before)
    out['slip_cm'] = round(slip * 100, 2)
    out['slip_cm_by_foot'] = by_foot
    out['leg_reach_max'] = round(max(max(x['Left']['reach'], x['Right']['reach']) for x in infos), 3)
    out['arm_reach_max'] = round(max(max(x['LeftArm'], x['RightArm']) for x in infos), 3)
    out['drop_max'] = round(max(x['drop'] for x in infos), 3)
    jumps = {}
    for nm in ('Hips', 'Spine2', 'Head', 'LeftHand', 'RightHand'):
        pos = [M[P + nm].translation for M in poses]
        worst, at = 0.0, None
        for j in range(2, len(pos)):
            if frames[j] in clip.strike or frames[j - 1] in clip.strike or frames[j - 2] in clip.strike:
                continue
            a = (pos[j] - pos[j - 1]) - (pos[j - 1] - pos[j - 2])
            if a.length * FPS > worst:
                worst, at = a.length * FPS, frames[j]
        jumps[nm] = (round(worst, 3), at)
    out['speed_jump_m_s_per_frame'] = jumps
    hp = [M[P + 'Hips'].translation for M in poses]
    out['hips_travel_m'] = round((hp[-1] - hp[0]).length, 2)
    # Contact ticks: each foot is on the stone where its heel or ball is under 2 cm and moves under 1 cm a frame.
    contacts = {}
    for side in ('Left', 'Right'):
        f = solver.foot[side]
        prev, on, spans = None, None, []
        for j, M in enumerate(poses):
            foot = M[P + side + 'Foot']
            R_ = foot.to_3x3() @ solver.footR[side].transposed()
            pts = [foot.translation + R_ @ (f[nm] - f['ankle']) for nm in ('ball', 'heel')]
            touching = any(q.z < .02 and (prev is None or (q - prev[k_]).length < .01) for k_, q in enumerate(pts))
            prev = pts
            if touching and on is None:
                on = j
            if not touching and on is not None:
                spans.append([on, j - 1])
                on = None
        if on is not None:
            spans.append([on, len(poses) - 1])
        contacts[side] = spans
    out['contacts'] = contacts
    # Clearance between each fist and the thigh and shin of its side.
    from mathutils import kdtree
    clear = 9.0
    for side in ('Left', 'Right'):
        for M in poses:
            legs = [M[P + side + bone] @ q for bone, pts in solver.legs[side].items() for q in pts]
            tree = kdtree.KDTree(len(legs))
            for i_, q in enumerate(legs):
                tree.insert(q, i_)
            tree.balance()
            for q in solver.fist[side]:
                clear = min(clear, tree.find(M[P + side + 'Hand'] @ q)[2])
    out['fist_leg_clearance_cm'] = round(clear * 100, 1)
    return out




def key_poses(body, name, seq):
    """An action from (world matrices, place) per frame: the hips move with their place, every other bone keeps its
    own turn. Location is keyed for every bone once (the stand's), for the hips every frame."""
    rig = body.rig
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data.action = action
    hips = P + 'Hips'
    for i, (M, place) in enumerate(seq):
        M = {n: place @ m for n, m in M.items()}
        bases = body.bases(M)
        for pb in rig.pose.bones:
            loc, q = bases[pb.name]
            pb.rotation_mode = 'QUATERNION'
            if i and pb.rotation_quaternion.dot(q) < 0:     # one side of the sphere: no long way round
                q = -q
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=i)
            if i == 0 or pb.name == hips:
                pb.location = loc
                pb.keyframe_insert('location', frame=i)
            if i == 0:
                pb.scale = (1, 1, 1)
                pb.keyframe_insert('scale', frame=0)
    return action


def world_slip(rig, solver, frames):
    """From the evaluated bones: each foot's ball and heel; while one is on the stone (under 2 cm), how far it moves."""
    scene = bpy.context.scene
    worst, where = 0.0, None
    held = {}
    for f in frames:
        scene.frame_set(f)
        for side in ('Left', 'Right'):
            pb = rig.pose.bones[P + side + 'Foot']
            m = rig.matrix_world @ pb.matrix
            R = m.to_3x3().normalized() @ solver.footR[side].transposed()
            ft = solver.foot[side]
            for nm in ('ball', 'heel'):
                p = m.translation + R @ (ft[nm] - ft['ankle'])
                key = side + nm
                if p.z < .02:
                    held.setdefault(key, p.copy())
                    d = Vector((p.x - held[key].x, p.y - held[key].y)).length
                    if d > worst:
                        worst, where = d, (f, key)
                else:
                    held.pop(key, None)
    return dict(world_slip_cm=round(worst * 100, 2), worst_at=where)


# ---------------------------------------------------------------- the body: longer arms, shoulder plates in two
ARM_UP, ARM_FORE, FIST_ALONG, FIST_WIDE = 1.10, 1.18, 1.18, 1.08
PLATE = {'Left': (5, 25), 'Right': (6, 26)}    # mantle piece, its new outer part (_PIECE index)
PLATE_IN, PLATE_OVERLAP = .55, .35             # the outer part starts this far inside the arm's joint, overlapping


def reshape(rig, body):
    """Ape arms on the colossus: the upper arm x1.10 along its bone, the forearm x1.18, the fist x1.18 along and x1.08
    across; the rest bones of the forearm, hand and fingers move with them (rigid stone: each piece is scaled about
    its own joint in the bind pose, every vertex keeps its one bone). Kneel is fitted again by the guardian lane's own
    refit (wrists where the statue holds the bowl), Stand keeps its turns. Then each shoulder plate is split in two
    overlapping rigid parts: the inner one stays on the collarbone, the outer one (new _PIECE 25 left, 26 right) rides
    the upper arm, so the plate bends between chest and arm instead of splitting off it."""
    import bmesh
    scale = rig.scale.x
    rig.scale = (1, 1, 1)
    bpy.context.view_layer.update()
    # Where elbows and wrists are in Kneel (the still statue holds the bowl there), before the arms grow.
    kneel = bpy.data.actions['Kneel']
    rig.animation_data.action = kneel
    bpy.context.scene.frame_set(int(kneel.frame_range[0]))
    marks = {pb.name: (pb.head.copy(), pb.matrix.to_3x3().normalized()) for pb in rig.pose.bones}
    rig.animation_data.action = None
    bones = rig.data.bones
    X = rig.matrix_world.inverted() @ body.matrix_world
    Xi = X.inverted()
    geo = {}
    for side in ('Left', 'Right'):
        A, E, W = (bones[P + side + n].head_local.copy() for n in ('Arm', 'ForeArm', 'Hand'))
        hb = bones[P + side + 'Hand']
        E2 = A + (E - A) * ARM_UP
        W2 = E2 + (W - E) * ARM_FORE
        geo[side] = dict(A=A, E=E, W=W, uA=(E - A).normalized(), uF=(W - E).normalized(),
                         uH=(hb.tail_local - hb.head_local).normalized(), E2=E2, W2=W2)
    names = {g.index: g.name for g in body.vertex_groups}
    for v in body.data.vertices:
        g = max(v.groups, key=lambda g: g.weight)
        name = names[g.group]
        for side, k in geo.items():
            p = X @ v.co
            if name == P + side + 'Arm':
                p = p + (ARM_UP - 1) * (p - k['A']).dot(k['uA']) * k['uA']
            elif name == P + side + 'ForeArm':
                p = p + (k['E2'] - k['E']) + (ARM_FORE - 1) * (p - k['E']).dot(k['uF']) * k['uF']
            elif name == P + side + 'Hand':
                q = p - k['W']
                along = q.dot(k['uH']) * k['uH']
                p = k['W2'] + along * FIST_ALONG + (q - along) * FIST_WIDE
            else:
                continue
            v.co = Xi @ p
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    eb = rig.data.edit_bones
    for side, k in geo.items():
        dE, dW = k['E2'] - k['E'], k['W2'] - k['W']
        for b in [eb[P + side + 'ForeArm']] + eb[P + side + 'ForeArm'].children_recursive:
            b.use_connect = False
        eb[P + side + 'Arm'].tail += dE
        for b in [eb[P + side + 'ForeArm']] + eb[P + side + 'ForeArm'].children_recursive:
            b.head += dE
            b.tail += dE
        eb[P + side + 'ForeArm'].tail += dW - dE
        for b in [eb[P + side + 'Hand']] + eb[P + side + 'Hand'].children_recursive:
            b.head += dW - dE
            b.tail += dW - dE
    bpy.ops.object.mode_set(mode='OBJECT')
    # Kneel again: every bone keeps its turn but the arms, which bend more (in the old elbow's plane) so each wrist is
    # where it was; the hands keep their turn in the world.
    rig.animation_data.action = kneel
    frame = int(kneel.frame_range[0])
    bpy.context.scene.frame_set(frame)
    pose = rig.pose.bones
    for side, k in geo.items():
        arm, fore, hand = (pose[P + side + n] for n in ('Arm', 'ForeArm', 'Hand'))
        S, H, E = arm.head.copy(), marks[hand.name][0], marks[fore.name][0]
        l1, l2 = (k['E2'] - k['A']).length, (k['W2'] - k['E2']).length
        d = max(abs(l1 - l2) + 1e-3, min(l1 + l2 - 1e-3, (H - S).length))
        u = (H - S).normalized()
        w = ((E - S) - u * (E - S).dot(u)).normalized()
        a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
        elbow = S + u * a + w * math.sqrt(max(0., l1 * l1 - a * a))
        for pb, to in ((arm, elbow), (fore, H)):
            # turn the bone so the next joint (not its tail) points at the goal
            nxt = pose[P + side + ('ForeArm' if pb is arm else 'Hand')].head
            spin = (nxt - pb.head).rotation_difference(to - pb.head).to_matrix().to_4x4()
            pb.matrix = Matrix.Translation(pb.head) @ spin @ Matrix.Translation(-pb.head) @ pb.matrix
            bpy.context.view_layer.update()
        hand.matrix = Matrix.Translation(hand.head) @ marks[hand.name][1].to_4x4()
        bpy.context.view_layer.update()
        for pb in (arm, fore, hand):
            pb.keyframe_insert('rotation_quaternion', frame=frame)
        print('KNEEL', side, 'wrist misses', round((pose[P + side + 'Hand'].head - H).length * scale, 3), 'm')
    rig.animation_data.action = None
    rig.scale = (scale,) * 3
    bpy.context.view_layer.update()
    # The shoulder plates in two.
    me = body.data
    bm = bmesh.new()
    bm.from_mesh(me)
    deform = bm.verts.layers.deform.active
    piece = bm.verts.layers.float.get('_PIECE')
    colour = bm.loops.layers.color.get('Color')
    index = {g.name: g.index for g in body.vertex_groups}
    for side, (old, new) in PLATE.items():
        sign = 1 if side == 'Left' else -1
        cut = sign * geo[side]['A'].x - PLATE_IN
        arm = index[P + side + 'Arm']
        faces = [f for f in bm.faces if all(round(v[piece]) == old for v in f.verts)]
        lateral = lambda f: sign * (X @ f.calc_center_median()).x
        outer = [f for f in faces if lateral(f) > cut - PLATE_OVERLAP]
        gone = [f for f in faces if lateral(f) > cut]
        made = bmesh.ops.duplicate(bm, geom=outer)['geom']
        for v in [g for g in made if isinstance(g, bmesh.types.BMVert)]:
            v[deform].clear()
            v[deform][arm] = 1.0
            v[piece] = float(new)
        for f in [g for g in made if isinstance(g, bmesh.types.BMFace)]:
            for loop in f.loops:
                c = loop[colour]
                loop[colour] = (c[0], c[1], c[2], new / 32)
        bmesh.ops.delete(bm, geom=gone, context='FACES')
        print('PLATE', side, 'faces', len(faces), 'outer part', len(outer), 'overlap', len(outer) - len(gone))
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.to_mesh(me)
    bm.free()
    me.update()
    for side, k in geo.items():
        print('ARM', side, 'upper', round((k['E2'] - k['A']).length * scale, 2), 'm, forearm',
              round((k['W2'] - k['E2']).length * scale, 2), 'm')


def export_colossus(rig, out):
    """As guardian_pieces.py's colossus export, with the clips."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.data.objects:
        o.select_set(o.type in ('ARMATURE', 'MESH'))
    bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True, export_normals=True, export_texcoords=True,
                              export_materials='EXPORT', export_image_format='JPEG', export_jpeg_quality=85,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, use_selection=True,
                              export_attributes=True, export_animations=True, export_animation_mode='ACTIONS',
                              export_skins=True, export_morph=False, export_tangents=False,
                              export_force_sampling=True, export_optimize_animation_size=True)
    print('EXPORTED', out, out.stat().st_size)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    source = OUT / 'source.glb'
    if not source.exists() or source.stat().st_mtime < SOURCE.stat().st_mtime:
        subprocess.run(f'npx -y @gltf-transform/cli@4.5.1 copy "{SOURCE}" "{source}"', shell=True, check=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    for o in list(bpy.data.objects):
        if o.name not in ('guardian_rig', 'guardian_body'):
            bpy.data.objects.remove(o)
    bpy.context.scene.render.fps = FPS          # the export times the keys by it
    rig = bpy.data.objects['guardian_rig']
    mesh = bpy.data.objects['guardian_body']
    reshape(rig, mesh)
    body = Body(rig)
    solver = Solver(body, mesh)
    report = {}
    w3, w2, wl = walk(3), walk(2), walk(3, look=1)
    m3, m2 = w3.marks, w2.marks
    t90, t45 = turn(90, 40), turn(45, 26)
    sm = smash()
    loop = list(range(m3['start'] + 2 * T, m3['start'] + 4 * T + 1))     # the middle loop: cyclic
    stop = list(range(m2['stop'], m2['end'] + 1))
    takes = [
        ('IdleBreath', idle(), list(range(0, 121))),
        ('WalkStart', w2, list(range(0, m2['start'] + 1))),
        ('WalkLoop', w3, loop),
        ('WalkLook', wl, loop),
        ('WalkStop', w2, stop),
        ('WalkStopR', mirrored(w2, 'WalkStopR'), stop),
        ('Turn90L', t90, list(range(0, t90.length + 1))),
        ('Turn90R', mirrored(t90, 'Turn90R'), list(range(0, t90.length + 1))),
        ('Turn45L', t45, list(range(0, t45.length + 1))),
        ('Turn45R', mirrored(t45, 'Turn45R'), list(range(0, t45.length + 1))),
        ('Smash', sm, list(range(0, sm.length + 1))),
    ]
    for make in (fist, sweep, stamp, backhand, throw, lambda: throw(twice=True), caught, stagger,
                 lambda: flinch('L'), lambda: flinch('R'), stamp_one, lambda: throw(one=True)):
        b = make()
        takes.append((b.name, b, list(range(0, b.length + 1))))
    for make in (knee_crash, downed_breath, rise):
        b = make()
        takes.append((b.name, b, list(range(0, b.length + 1))))
        r = mirrored(b, b.name[:-1] + 'R')
        takes.append((r.name, r, list(range(0, b.length + 1))))
    lp = limp()
    takes.append(('LimpLoopL', lp, list(range(66, 133))))
    lr = mirrored(lp, 'LimpLoopR')
    takes.append(('LimpLoopR', lr, list(range(66, 133))))
    for make in (collapse, charge):
        b = make()
        takes.append((b.name, b, list(range(0, b.length + 1))))
    if MODE == 'debug':
        name, clip, frames = next(t for t in takes if t[0] == ARGS[3])
        poses, infos = bake(solver, clip, frames)
        for t, M, info in zip(frames, poses, infos):
            hp = M[P + 'Hips'].translation
            sh = M[P + 'LeftArm'].translation
            hd = M[P + 'LeftHand'].translation
            hr = M[P + 'RightHand'].translation
            fl, fr = solver.fist_at(M, 'Left'), solver.fist_at(M, 'Right')
            print(f"FIST {t:4d} L {fl[0].x:5.2f} {fl[0].y:5.2f} {fl[0].z:5.2f} low {fl[1]:5.2f} R {fr[0].x:5.2f} {fr[0].y:5.2f} {fr[0].z:5.2f} low {fr[1]:5.2f}")
            print(f"DBG {t:4d} hips {hp.x:6.2f} {hp.y:6.2f} {hp.z:5.2f} legs {info['Left']['reach']:.3f} {info['Right']['reach']:.3f} "
                  f"arms {info['LeftArm']:.2f} {info['RightArm']:.2f} shL {sh.x:5.2f} {sh.y:5.2f} {sh.z:5.2f} "
                  f"handL {hd.x:5.2f} {hd.y:5.2f} {hd.z:5.2f} handR {hr.z:5.2f} drop {info['drop']:.3f} R {hr.x:5.2f} {hr.y:5.2f} kneeLz {M[P + 'LeftLeg'].translation.z:5.2f} kneeRz {M[P + 'RightLeg'].translation.z:5.2f} footR {M[P + 'RightFoot'].translation.y:5.2f} {M[P + 'RightFoot'].translation.z:5.2f}")
        return
    baked = {}
    for name, clip, frames in takes:
        poses, infos = bake(solver, clip, frames)
        baked[name] = poses
        report[name] = dict(frames=len(frames) - 1, seconds=round((len(frames) - 1) / FPS, 2),
                            **check(solver, clip, poses, infos, frames))
        if name in ('WalkLoop', 'LimpLoopL', 'LimpLoopR'):
            a, b = poses[0], poses[-1]
            off = b[P + 'Hips'].translation - a[P + 'Hips'].translation
            worst = max(((a[n].translation + off) - b[n].translation).length for n in a)
            report[name]['seam_cm'] = round(worst * 100, 2)
            report[name]['travel_per_loop_m'] = round(off.length, 3)
            report[name]['speed_m_s'] = round(off.length / (len(frames) - 1) * FPS, 2)
        if name == 'WalkLook':
            a, b = poses[0], baked['WalkLoop'][0]
            report[name]['start_differs_from_loop_cm'] = round(max((a[n].translation - b[n].translation).length for n in a) * 100, 2)
        if name in ('WalkStop', 'WalkStopR'):
            # where the stop starts against the loop's plant it continues from (frame 0 left, frame 33 right)
            a, b = poses[0], baked['WalkLoop'][0 if name == 'WalkStop' else T]
            off = b[P + 'Hips'].translation - a[P + 'Hips'].translation
            off.z = 0
            body_only = [n for n in a if not any(k in n for k in ('HandThumb', 'HandIndex', 'HandMiddle', 'HandRing', 'HandPinky', 'Toe', 'HeadTop'))]
            report[name]['start_vs_loop_plant_cm'] = round(max(((a[n].translation + off) - b[n].translation).length for n in body_only) * 100, 1)
        if name == 'WalkStopR':
            # WalkStopR begins where WalkLoop's second plant (frame 33) is, mirrored: how far each joint is off
            a, b = poses[0], baked['WalkLoop'][T]
            off = b[P + 'Hips'].translation - a[P + 'Hips'].translation
            off.z = 0
            report[name]['start_vs_loop_frame33_cm'] = round(max(((a[n].translation + off) - b[n].translation).length
                                                                 for n in a if 'Hand' not in n or n.endswith('Hand')) * 100, 1)
            diffs = sorted(((((a[n].translation + off) - b[n].translation).length, n) for n in a if not any(k in n for k in ('HandThumb', 'HandIndex', 'HandMiddle', 'HandRing', 'HandPinky', 'Toe', 'HeadTop'))), reverse=True)[:8]
            print('STOPR', [(round(d * 100, 1), n[10:]) for d, n in diffs])
        if getattr(clip, 'marks', None) and 'hit' in clip.marks and name.startswith(('Smash', 'Fist', 'Sweep', 'Stamp', 'Backhand', 'Throw', 'Charge', 'Caught')):
            hit = clip.marks['hit']
            M = poses[hit]
            mid = (poses[0][P + 'LeftFoot'].translation + poses[0][P + 'RightFoot'].translation) / 2
            root = Vector((mid.x, mid.y, 0))
            game = lambda v: [round(v.x, 3), round(v.z, 3), round(-v.y, 3)]     # x his left, y up, z forward
            imp = {}
            for side in ('Left', 'Right'):
                centre, low = solver.fist_at(M, side)
                imp['fist' + side] = dict(centre=game(centre - root), lowest_m=round(low, 3))
            for side in ('Left', 'Right'):
                imp['foot' + side] = game(M[P + side + 'Foot'].translation - root)
            pelvis = M[P + 'Hips'].translation - root
            imp['pelvis'] = game(pelvis)
            report[name]['impact'] = dict(frame=hit, seconds=round(hit / FPS, 3), **imp)
            if name == 'Smash':
                lows = [min(solver.fist_at(poses[t], s_)[1] for s_ in ('Left', 'Right')) for t in range(hit + 12, clip.marks['free'] - 3)]
                report[name]['stuck'] = dict(frames=[hit + 12, clip.marks['free'] - 3], fist_lowest_m=round(min(lows), 3),
                                             fist_sunk_m=round(-sum(lows) / len(lows), 3),
                                             arm_stretch_max=round(max(max(infos[t]['LeftArm'], infos[t]['RightArm'])
                                                                       for t in range(hit + 12, clip.marks['free'] - 3)), 3))
                end = poses[-1][P + 'Hips'].translation - root
                report[name]['end_root_travel_game'] = game(Vector((end.x, end.y, 0)))
        print('CHECK', name, json.dumps(report[name]))

    def feet_mid(M):
        m = (M[P + 'LeftFoot'].translation + M[P + 'RightFoot'].translation) / 2
        return Vector((m.x, m.y, 0))
    # Each clip starts with the middle of its feet at the origin (the idle stays where the stance stands).
    for name, poses in baked.items():
        if name in DRAFTS:      # reported and filmed, not shipped yet
            continue
        mid = feet_mid(poses[0]) if name != 'IdleBreath' else Vector()
        key_poses(body, name, [(M, Matrix.Translation((-mid.x, -mid.y, 0))) for M in poses])
    rig.animation_data.action = None
    (OUT / 'report.json').write_text(json.dumps(report, indent=1))
    export_colossus(rig, OUT / 'guardian-colossus-anim.glb')
    # The takes to film: WalkLoop three times, the Smash, then each other clip on its own (rows only).
    if MODE in ('v5', 'v6'):
        # The driver's playblast: the Smash; KneeCrashL, one DownedBreathL, RiseL; three LimpLoopL.
        seq, marks = [], {'smash': 0}
        seq += [(M, Matrix()) for M in baked['Smash']]
        marks['knee'] = len(seq)
        for name in ('KneeCrashL', 'DownedBreathL', 'RiseL'):
            marks['row' + name] = len(seq)
            seq += [(M, Matrix()) for M in baked[name][:-1]]
        marks['limp'] = len(seq)
        for k in range(3):
            seq += [(M, Matrix.Translation((0, -LIMP * k, 0))) for M in baked['LimpLoopL'][:-1]]
        marks['end'] = len(seq)
        bpy.context.scene.render.fps = FPS
        key_poses(body, 'Playblast', seq)
        shoot5(rig, seq, marks)
        return
    seq, marks = [], {}
    marks['smash'] = 0
    seq += [(M, Matrix()) for M in baked['Smash']]
    for name in [b for b in BLOWS if b in baked]:
        marks[name] = len(seq)
        seq += [(M, Matrix()) for M in baked[name]]
    marks['end'] = len(seq)
    bpy.context.scene.render.fps = FPS
    key_poses(body, 'Playblast', seq)
    cuts = sorted(v for v in marks.values())
    parts = [world_slip(rig, solver, range(a, b)) for a, b in zip(cuts, cuts[1:])]
    report['playblast'] = dict(frames=len(seq), marks=marks, **max(parts, key=lambda r: r['world_slip_cm']))
    print('CHECK playblast', json.dumps(report['playblast']))
    (OUT / 'report.json').write_text(json.dumps(report, indent=1))
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'anim.blend'))
    if MODE in ('render', 'rows', 'quick'):
        shoot(rig, seq, marks)


# ---------------------------------------------------------------- the playblast
def stage(rig):
    scene = bpy.context.scene
    for engine in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            pass
    scene.eevee.taa_render_samples = 14
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.render.fps = FPS
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    # Dusk: a deep blue sky light, a warm low key from the front-left of the camera, a cold rim from behind.
    world = bpy.data.worlds.new('dusk')
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    bg = nodes['Background']
    bg.inputs[0].default_value = (.045, .065, .16, 1)
    bg.inputs[1].default_value = 1.6
    # What the camera sees behind him is a darker dusk than the light the sky gives.
    seen = nodes.new('ShaderNodeBackground')
    seen.inputs[0].default_value = (.018, .026, .06, 1)
    path = nodes.new('ShaderNodeLightPath')
    mix = nodes.new('ShaderNodeMixShader')
    links.new(path.outputs['Is Camera Ray'], mix.inputs[0])
    links.new(bg.outputs[0], mix.inputs[1])
    links.new(seen.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], nodes['World Output'].inputs['Surface'])
    scene.world = world
    def sun(name, color, energy, rx, rz):
        light = bpy.data.lights.new(name, 'SUN')
        light.color, light.energy, light.angle = color, energy, D(3)
        o = bpy.data.objects.new(name, light)
        o.rotation_euler = (D(rx), 0, D(rz))
        scene.collection.objects.link(o)
        return o
    sun('key', (1, .72, .46), 4.5, 56, 45)
    sun('rim', (.45, .58, 1), 2.2, 66, -125)
    # Stone of the body: pale blue-grey, darkened by the baked occlusion (R of its colour).
    stone = bpy.data.materials.new('stone')
    stone.use_nodes = True
    nt = stone.node_tree
    bsdf = nt.nodes['Principled BSDF']
    attr = nt.nodes.new('ShaderNodeAttribute')
    attr.attribute_name = 'Color'
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(attr.outputs['Color'], sep.inputs[0])
    ramp = nt.nodes.new('ShaderNodeMapRange')
    ramp.inputs['To Min'].default_value = .35
    nt.links.new(sep.outputs[0], ramp.inputs['Value'])
    mul = nt.nodes.new('ShaderNodeMix')
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs['Factor'].default_value = 1
    mul.inputs['A'].default_value = (.62, .63, .7, 1)
    nt.links.new(ramp.outputs[0], mul.inputs['B'])
    nt.links.new(mul.outputs['Result'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .88
    body = bpy.data.objects['guardian_body']
    body.data.materials.clear()
    body.data.materials.append(stone)
    # The floor: dark paving with a line every metre and a stronger one every five, so travel reads.
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0))
    floor = bpy.context.active_object
    mat = bpy.data.materials.new('floor')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    xyz = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], xyz.inputs[0])
    def lines(scale, width):
        outs = []
        for axis in ('X', 'Y'):
            a = nt.nodes.new('ShaderNodeMath'); a.operation = 'MULTIPLY'; a.inputs[1].default_value = 1 / scale
            nt.links.new(xyz.outputs[axis], a.inputs[0])
            b = nt.nodes.new('ShaderNodeMath'); b.operation = 'PINGPONG'; b.inputs[1].default_value = .5
            nt.links.new(a.outputs[0], b.inputs[0])
            c = nt.nodes.new('ShaderNodeMath'); c.operation = 'LESS_THAN'; c.inputs[1].default_value = width / scale
            nt.links.new(b.outputs[0], c.inputs[0])
            outs.append(c)
        m = nt.nodes.new('ShaderNodeMath'); m.operation = 'MAXIMUM'
        nt.links.new(outs[0].outputs[0], m.inputs[0]); nt.links.new(outs[1].outputs[0], m.inputs[1])
        return m
    fine, bold = lines(1, .025), lines(5, .06)
    mix1 = nt.nodes.new('ShaderNodeMix'); mix1.data_type = 'RGBA'
    mix1.inputs['A'].default_value = (.055, .06, .08, 1)
    mix1.inputs['B'].default_value = (.12, .13, .17, 1)
    nt.links.new(fine.outputs[0], mix1.inputs['Factor'])
    mix2 = nt.nodes.new('ShaderNodeMix'); mix2.data_type = 'RGBA'
    nt.links.new(mix1.outputs['Result'], mix2.inputs['A'])
    mix2.inputs['B'].default_value = (.22, .2, .2, 1)
    nt.links.new(bold.outputs[0], mix2.inputs['Factor'])
    nt.links.new(mix2.outputs['Result'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .95
    floor.data.materials.append(mat)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 32
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def segment(marks, f):
    order = sorted((v, k) for k, v in marks.items() if k != 'end')
    name = None
    for start, k in order:
        if f >= start:
            name = k
    return name, marks[name], next((v for v, k in order if v > marks[name]), marks['end'])


def place_camera(cam, seq, marks, f, view):
    """side: low on the giant's left; 34: low, ahead of him and to his left. Walks are followed (smoothed), the rest
    stand still."""
    hips = P + 'Hips'
    name, a, b = segment(marks, f)
    if name in ('walk', 'WalkStart', 'WalkStop', 'WalkStopR'):
        ys = [(seq[min(max(a, j), b - 1)][1] @ seq[min(max(a, j), b - 1)][0][hips]).translation.y for j in range(f - 24, f + 25)]
        y = sum(ys) / len(ys) - .8
    else:
        y = -2.6 if name == 'smash' else -.6
    if view == 'side':
        cam.location = (19.0, y, 2.1)
        aim = Vector((0, y - .2, 4.3))
    else:
        cam.location = (12.5, y - 14.5, 2.1)
        aim = Vector((0, y - .6, 4.3))
    cam.rotation_euler = (aim - cam.location).to_track_quat('-Z', 'Y').to_euler()


DRAFTS = set()     # clips filmed and reported but kept out of the file
BLOWS = ['Fist', 'Sweep', 'Stamp', 'Backhand', 'Throw', 'ThrowTwice', 'Charge', 'Caught', 'Stagger', 'FlinchL', 'FlinchR',
         'KneeCrashL', 'KneeCrashR', 'DownedBreath', 'RiseL', 'RiseR', 'LimpLoopL', 'LimpLoopR', 'Collapse', 'StampOne', 'ThrowOne']


def shoot5(rig, seq, marks):
    """v5 films: the Smash, KneeCrashL-DownedBreathL-RiseL and three LimpLoopL, each from the side and 3/4 front
    (the Smash also at half speed), and a row of each clip."""
    scene = bpy.context.scene
    cam = stage(rig)
    scene.render.image_settings.file_format = 'PNG'
    root = OUT / 'frames'
    for view in ('side', '34'):
        (root / view).mkdir(parents=True, exist_ok=True)
    takes = [('smash', marks['smash'], marks['knee']), ('knee', marks['knee'], marks['limp']), ('limp', marks['limp'], marks['end'])]
    hips = P + 'Hips'

    def aim(f, view):
        name = next(t for t, a, b in takes if a <= f < b)
        a, b = next((a, b) for t, a, b in takes if t == name)
        if name == 'limp':
            ys = [(seq[min(max(a, j), b - 1)][1] @ seq[min(max(a, j), b - 1)][0][hips]).translation.y for j in range(f - 24, f + 25)]
            y = sum(ys) / len(ys) - .8
        else:
            y = -2.6 if name == 'smash' else -.6
        if view == 'side':
            cam.location, at = (19.0, y, 2.1), Vector((0, y - .2, 4.0 if name != 'knee' else 3.2))
        else:
            cam.location, at = (12.5, y - 14.5, 2.1), Vector((0, y - .6, 4.0 if name != 'knee' else 3.2))
        cam.rotation_euler = (at - cam.location).to_track_quat('-Z', 'Y').to_euler()
    lock = SHARED / 'gpu.lock'
    import time
    for take, a0, b0 in takes:        # one take per hold of the lock: the machine is shared
        jobs = sorted((f, v) for f in range(a0, b0) for v in ('side', '34')
                      if not (root / v / f'{f:04d}.png').exists())      # a stopped take resumes where it was
        if not jobs:
            continue
        while True:
            try:
                lock.mkdir()
                break
            except FileExistsError:
                time.sleep(3)          # look often, so a free lock is not always taken by someone else first
        (lock / 'owner').write_text(f'guardian-motion {MODE} playblast {take} (claude)')
        try:
            for f, view in jobs:
                scene.frame_set(f)
                aim(f, view)
                scene.render.filepath = str(root / view / f'{f:04d}.png')
                bpy.ops.render.render(write_still=True)
        finally:
            (lock / 'owner').unlink(missing_ok=True)
            try:
                lock.rmdir()
            except OSError:
                pass
        time.sleep(30)                # leave a gap for another job to take the lock
    ff = 'ffmpeg -y -loglevel error'
    for take, a, b in takes:
        for view in ('side', '34'):
            subprocess.run(f'{ff} -framerate 30 -start_number {a} -i "{root / view}/%04d.png" -vf "trim=end_frame={b - a}" '
                           f'-c:v libx264 -pix_fmt yuv420p -crf 17 "{MOTION}/{MODE}-{take}-{view}.mp4"', shell=True, check=True)
    a, b = marks['smash'], marks['knee']
    subprocess.run(f'{ff} -framerate 30 -start_number {a} -i "{root / "side"}/%04d.png" -vf "trim=end_frame={b - a},setpts=2*PTS" '
                   f'-r 30 -c:v libx264 -pix_fmt yuv420p -crf 17 "{MOTION}/{MODE}-smash-side-half.mp4"', shell=True, check=True)
    rows = {'Smash': [marks['smash'] + k for k in (10, 30, 40, 46, 50, 54, 57, 70, 104, 114, 124, 160)]}
    for name, nxt in (('KneeCrashL', 'rowDownedBreathL'), ('DownedBreathL', 'rowRiseL'), ('RiseL', 'limp')):
        a, b = marks['row' + name], marks[nxt]
        rows[name] = [a + round(i * (b - 1 - a) / 9) for i in range(10)]
    rows['LimpLoopL'] = [marks['limp'] + round(i * 65 / 9) for i in range(10)]
    for n, pick in rows.items():
        listing = OUT / f'row5-{n}.txt'
        listing.write_text(''.join(f"file '{(root / 'side' / f'{f:04d}.png').as_posix()}'\nduration 1\n" for f in pick))
        tile = '6x2' if len(pick) == 12 else '5x2'
        subprocess.run(f'{ff} -f concat -safe 0 -i "{listing}" -vf "scale=512:-1,tile={tile}" -frames:v 1 -q:v 3 '
                       f'"{MOTION}/{MODE}-{n}.jpg"', shell=True, check=True)
    print('SHOT5', marks, flush=True)


def shoot(rig, seq, marks):
    """v4 films: the Smash from the side and a low frontal still at its impact; every blow in sequence from the side and
    3/4 front; a row of each."""
    scene = bpy.context.scene
    cam = stage(rig)
    scene.render.image_settings.file_format = 'PNG'
    root = OUT / 'frames'
    for view in ('side', '34', 'front'):
        (root / view).mkdir(parents=True, exist_ok=True)
    hit = marks['smash'] + 54
    names = [n for n in BLOWS if n in marks]
    first = marks[names[0]] if names else marks['end']
    rows = {'Smash': ('side', [marks['smash'] + k for k in (10, 30, 40, 46, 50, 54, 57, 70, 104, 114, 124, 160)])}
    for name in names:
        a, b = marks[name], segment(marks, marks[name])[2]
        rows[name] = ('side', [a + round(i * (b - 1 - a) / 9) for i in range(10)])
    jobs = {(f, v) for v, pick in rows.values() for f in pick} | {(hit, 'front')}
    if MODE == 'render':
        jobs |= {(f, 'side') for f in range(marks['smash'], first)}
        jobs |= {(f, v) for f in range(first, marks['end']) for v in ('side', '34')}
    if MODE == 'quick':
        scene.render.resolution_percentage = 50
        scene.eevee.taa_render_samples = 8
    lock = SHARED / 'gpu.lock'
    import time
    while True:
        try:
            lock.mkdir()
            break
        except FileExistsError:
            print('WAITING gpu.lock', flush=True)
            time.sleep(20)
    (lock / 'owner').write_text('guardian-motion v4 playblast (claude)')
    try:
        for f, view in sorted(jobs):
            scene.frame_set(f)
            if view == 'front':     # low, in front of him, a little to his left: the fists under the chest
                cam.location = (2.4, -15.5, 1.0)
                cam.rotation_euler = (Vector((.1, -4.6, 2.6)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            else:
                place_camera(cam, seq, marks, f, view)
            scene.render.filepath = str(root / view / f'{f:04d}.png')
            bpy.ops.render.render(write_still=True)
    finally:
        (lock / 'owner').unlink(missing_ok=True)
        try:
            lock.rmdir()
        except OSError:
            pass
    ff = 'ffmpeg -y -loglevel error'
    dest = MOTION if MODE != 'quick' else OUT
    if MODE == 'render':
        films = [('smash', marks['smash'], first, ('side',))]
        if names:
            films.append(('blows', first, marks['end'], ('side', '34')))
        for take, a, b, views in films:
            for view in views:
                subprocess.run(f'{ff} -framerate 30 -start_number {a} -i "{root / view}/%04d.png" -vf "trim=end_frame={b - a}" '
                               f'-c:v libx264 -pix_fmt yuv420p -crf 17 "{dest}/v4-{take}-{view}.mp4"', shell=True, check=True)
    subprocess.run(f'{ff} -i "{root / "front"}/{hit:04d}.png" -q:v 2 "{dest}/v4-smash-impact.jpg"', shell=True, check=True)
    for n, (view, pick) in rows.items():
        listing = OUT / f'row-{n}.txt'
        listing.write_text(''.join(f"file '{(root / view / f'{f:04d}.png').as_posix()}'\nduration 1\n" for f in pick))
        tile = '6x2' if len(pick) == 12 else '5x2'
        subprocess.run(f'{ff} -f concat -safe 0 -i "{listing}" -vf "scale=512:-1,tile={tile}" -frames:v 1 -q:v 3 '
                       f'"{dest}/v4-{n}.jpg"', shell=True, check=True)
    print('SHOT', marks, flush=True)


MOTION = SHARED / 'concepts/keeper/guardian/motion'


if __name__ == '__main__':
    main()
