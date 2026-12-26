"""Old Antler's skeleton and every motion as plain numbers: the one source for public/antler.glb (tools/antler.py bakes
these poses onto his bones in Blender) and for the rules' src/levels/isle/forest/antlerPath.js (written from the same
poses), so the drawn back and the rules' board never part.

Without Blender:  python tools/antler_motion.py src/levels/isle/forest/antlerPath.js

His own frame here, in metres: x ahead, y to his left, z up, his feet's ground at z = 0, his root under his middle.
The rules' frame in the JS file is x ahead, y up, z to his right (see the file's header).

A pose is a dict:
  body   (dx, dy, dz, yaw, pitch, roll): the torso and everything on the back move as one rigid block about PIVOT;
         degrees; yaw + turns to his left, pitch + lifts the nose, roll + lowers his right side
  neck, head (yaw, pitch, roll) in degrees, each about its own joint, after its parent; pitch + bows the head down
  feet   {leg: (x, y, z)} where each hoof's sole stands, in his frame; legs bend to reach it (two-bone IK)
  burn   0..1 how far he leans in pain (only for the look of the legs; none of the rules)
"""
import json
import math
import sys

import numpy as np

FPS = 30
# The body as the driver fixed it (2026-12-26): board 16 x 9 m, its top 11 m over his feet standing, 2.5 m asleep,
# antler tips about 18 m.
BOARD = dict(centre=(-0.6, 0.0, 11.0), half=(8.0, 4.5), corner=2.5, rim=1.0)   # walkable: the rounded rectangle
BOARD_GAP = .25                  # the drawn moss stays within this of the board (tools/antler.py measures it)
PIVOT = np.array((0.0, 0.0, 8.6))
NECK = np.array((5.4, 0.0, 9.2))           # the neck turns about here (set from the built body, tools/antler.py)
HEAD = np.array((7.8, 0.0, 8.4))           # the head about here
MUZZLE = np.array((12.2, 0.0, 5.0))        # the head point the rules read (waking, the gore)
ANTLERS = {                                # each blade: root on the brow, tip, and its lower edge (inner, outer)
    'L': dict(root=(8.5, 2.4, 9.7), tip=(7.6, 7.0, 17.5), low=((8.6, 3.0, 10.0), (8.0, 9.0, 13.0))),
    'R': dict(root=(8.5, -2.4, 9.7), tip=(7.6, -7.0, 17.5), low=((8.6, -3.0, 10.0), (8.0, -9.0, 13.0))),
}
# Legs: hip (or shoulder) joint, the hoof's sole standing, and which way the knee points (+1 ahead, -1 back).
LEGS = {
    'FL': dict(hip=(4.3, 3.4, 6.9), foot=(4.3, 3.85, 0.0), knee=1),
    'FR': dict(hip=(4.3, -3.4, 6.9), foot=(4.3, -3.85, 0.0), knee=1),
    'HL': dict(hip=(-6.0, 1.6, 7.1), foot=(-6.0, 1.7, 0.0), knee=-1),
    'HR': dict(hip=(-6.0, -1.6, 7.1), foot=(-6.0, -1.7, 0.0), knee=-1),
}
UPPER, LOWER, SOLE = 3.4, 3.1, 0.9          # thigh, shin, and the hoof's height (ankle over the sole)
# On the board, in its own frame (u ahead, w to his left, from its centre): the three root-spines, the four torches'
# flames on their 1.8 m pillars, the forest's cold fire bowl in the middle (isle-forest's places, 2026-12-26).
ROOTS = {'front': (2.2, 1.0, 0.0), 'middle': (0.0, -2.2, 0.0), 'rear': (-2.2, 1.0, 0.0)}   # 4 m clear of every pillar
ROOT_TALL = 2.6
TORCHES = {'FL': (6.2, 2.7, 2.25), 'FR': (6.2, -2.7, 2.25), 'HL': (-6.2, 2.7, 2.25), 'HR': (-6.2, -2.7, 2.25)}   # 1.8 m inset
BOWL = (0.0, 0.0, 0.7)

STAND = dict(body=(0, 0, 0, 0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0), feet={k: v['foot'] for k, v in LEGS.items()})


# --- rotations -----------------------------------------------------------------------------------------------------

def rot(axis, degrees):
    a = math.radians(degrees)
    c, s = math.cos(a), math.sin(a)
    if axis == 'x':
        return np.array(((1, 0, 0), (0, c, -s), (0, s, c)))
    if axis == 'y':
        return np.array(((c, 0, s), (0, 1, 0), (-s, 0, c)))
    return np.array(((c, -s, 0), (s, c, 0), (0, 0, 1)))


def turn(yaw, pitch, roll):
    """yaw about z (+ to his left), pitch lifts the nose (+), roll lowers his right side (+)."""
    return rot('z', yaw) @ rot('y', -pitch) @ rot('x', roll)


def frame(rotation, at):
    m = np.eye(4)
    m[:3, :3], m[:3, 3] = rotation, at
    return m


def about(point, rotation):
    """A turn about a point, as a 4x4."""
    point = np.asarray(point, float)
    return frame(rotation, point - rotation @ point)


def apply(m, p):
    return m[:3, :3] @ np.asarray(p, float) + m[:3, 3]


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def ease(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def blend(p, q, t):
    """Pose p turned into q by t (0..1)."""
    return dict(body=mix(p['body'], q['body'], t), neck=mix(p['neck'], q['neck'], t), head=mix(p['head'], q['head'], t),
                feet={k: mix(p['feet'][k], q['feet'][k], t) for k in LEGS},
                fall=p.get('fall', 0.0) + (q.get('fall', 0.0) - p.get('fall', 0.0)) * t)


def foot(k, dx=0.0, dz=0.0):
    """Hoof k moved from where it stands: dx ahead, dz up."""
    x, y, z = LEGS[k]['foot']
    return (x + dx, y, z + dz)


def pose(body=(0, 0, 0, 0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0), feet=None, fall=0.0):
    """fall: 0 the antlers stand, 1 they lie fallen beside him (asleep, at rest)."""
    f = {k: v['foot'] for k, v in LEGS.items()}
    f.update(feet or {})
    return dict(body=tuple(body), neck=tuple(neck), head=tuple(head), feet=f, fall=fall)


# --- one posed skeleton -----------------------------------------------------------------------------------------------

def solve(p):
    """Every bone's 4x4 (a turn and a shift of its rest place) and the leg joints, for pose p."""
    dx, dy, dz, yaw, pitch, roll = p['body']
    body = frame(np.eye(3), (dx, dy, dz)) @ about(PIVOT, turn(yaw, pitch, roll))
    yn, pn, rn = p['neck']
    yh, ph, rh = p['head']
    neck = body @ about(NECK, turn(yn, -pn, rn))         # neck and head: pitch + bows down
    head = neck @ about(HEAD, turn(yh, -ph, rh))
    # The antlers on their own bones: asleep they lie down and outward beside the mound like two fallen trees.
    fall = p.get('fall', 0.0)
    antlers = {k: head @ about(ANTLERS[k]['root'], turn(0, -18 * fall, -side * 44 * fall)) for k, side in (('L', 1), ('R', -1))}
    legs = {}
    for k, leg in LEGS.items():
        hip = apply(body, leg['hip'])
        ankle = np.asarray(p['feet'][k], float) + (0, 0, SOLE)
        reach = np.linalg.norm(ankle - hip)
        if reach > UPPER + LOWER - 1e-3:                  # out of reach: the leg stretches straight toward it
            ankle = hip + (ankle - hip) * (UPPER + LOWER - 1e-3) / reach
        legs[k] = dict(hip=hip, ankle=ankle, sole=ankle - (0, 0, SOLE), knee=knee_of(hip, ankle, body, leg['knee']))
    return dict(body=body, neck=neck, head=head, antlers=antlers, legs=legs, fall=fall)


def knee_of(hip, ankle, body, side):
    """Two-bone IK: the knee where thigh and shin meet, bent ahead (side +1) or back (-1) of the body's own front."""
    d = ankle - hip
    n = np.linalg.norm(d)
    reach = min(n, UPPER + LOWER - 1e-3)
    d = d / max(n, 1e-6)
    a = (UPPER ** 2 - LOWER ** 2 + reach ** 2) / (2 * reach)
    h = math.sqrt(max(UPPER ** 2 - a ** 2, 0))
    ahead = body[:3, :3] @ np.array((1.0, 0, 0)) * side
    bend = ahead - d * ahead.dot(d)
    bend = bend / max(np.linalg.norm(bend), 1e-6)
    return hip + d * a + bend * h


def board_of(s):
    """Board centre and its turns (yaw, pitch, roll in degrees, his frame) in solved skeleton s."""
    m = s['body']
    centre = apply(m, BOARD['centre'])
    r = m[:3, :3]
    pitch = math.degrees(math.asin(max(-1, min(1, r[2, 0]))))
    yaw = math.degrees(math.atan2(r[1, 0], r[0, 0]))
    roll = math.degrees(math.atan2(-r[2, 1], r[2, 2]))
    return centre, (yaw, pitch, roll)


def on_board(s, u, w, up):
    c = np.asarray(BOARD['centre'], float) + (u, w, up)
    return apply(s['body'], c)


# --- the clips --------------------------------------------------------------------------------------------------------
# Each clip: (seconds, loop, fn(t in seconds) -> pose). Walk and Run are in place: the rules move his root.

SLEEP_DROP = -4.1                # belly on the floor, legs folded: the board 6.9 m over his root (his bed's floor, 4.4 m
                                 # under the glade, so the board stands 2.5 m over the glade)
BED = (7.0, 4.4)                 # Wake: his root climbs out of the bed, this far ahead and up


def folded(k, drop, tuck=1.0):
    """Where hoof k is tucked when the body sinks by drop (its legs folded under the body)."""
    leg = LEGS[k]
    hx, hy, hz = leg['hip']
    front = k[0] == 'F'
    under = hz + drop - 1.0
    return mix(leg['foot'], (hx + (1.6 if front else 2.2), hy * .9, under), tuck)


def sleep_pose(breath=0.0):
    return pose(body=(0, 0, SLEEP_DROP + breath * .06, 0, 0, 0), neck=(0, -10, 0), head=(0, 8, 0),
                feet={k: folded(k, SLEEP_DROP) for k in LEGS}, fall=1.0)


IDLE = pose(neck=(0, -4, 0), head=(0, 0, 0))


def idle(t):
    b = math.sin(2 * math.pi * t / 4)
    return pose(body=(0, 0, b * .08, 0, b * .4, 0), neck=(math.sin(2 * math.pi * t / 8) * 4, -4 + b * 2, 0), head=(0, b, 0))


def sleep(t):
    return sleep_pose(math.sin(2 * math.pi * t / 6))


def wake_root(t):
    """Where his root goes in Wake, from the bed's floor up onto the glade: (ahead, up, yaw)."""
    k = ease((t - 1.4) / 3.6)
    return (BED[0] * k, BED[1] * ease(min(1, max(0, (t - 1.4) / 3.0))), 0.0)


def wake(t):
    """5 s: the head comes out first, then the glade rises evenly while his root steps up out of the bed; the board
    never tilts past 5 degrees. In his root's frame the body is lowered by the root's own climb, so in the world it
    rises smoothly."""
    s = sleep_pose()
    if t < 1.4:
        k = ease(t / 1.4)
        return blend(s, pose(body=s['body'], neck=(0, 4, 0), head=(0, -4, 0), feet=s['feet'], fall=.3), k)
    k = ease((t - 1.4) / 3.6)
    up = blend(pose(body=s['body'], neck=(0, 4, 0), head=(0, -4, 0), feet=s['feet'], fall=.3), IDLE, k)
    body = list(up['body'])
    body[4] = 4.5 * math.sin(math.pi * k)                 # front first: the nose lifts a little while he rises
    up['body'] = tuple(body)
    return up


GAIT = ('HL', 'FL', 'HR', 'FR')                          # a heavy lateral walk: each foot a quarter apart


def gait(t, period, speed, stance, lift, bob, roll, nod, legs_lead=None):
    """One looped walk or run in place at `speed` m/s: each hoof stands `stance` of the period and slides back with
    the ground, then swings forward lifted `lift` m."""
    phase = (t / period) % 1
    feet = {}
    reach = speed * period * stance              # how far a standing hoof slides back
    for i, k in enumerate(legs_lead or GAIT):
        f = (phase - i / 4) % 1
        x0, y0, _ = LEGS[k]['foot']
        if f < stance:                             # on the ground
            x, z = x0 + reach / 2 - reach * f / stance, 0.0
        else:                                      # swinging forward
            g = (f - stance) / (1 - stance)
            x, z = x0 - reach / 2 + reach * ease(g), lift * math.sin(math.pi * g)
        feet[k] = (x, y0, z)
    w = 2 * math.pi * phase
    return pose(body=(0, 0, -bob * (1 - math.cos(2 * w)) / 2, 0, nod * .3 * math.sin(2 * w), roll * math.sin(w)),
                neck=(roll * .8 * math.sin(w), -4 + nod * math.sin(2 * w + 1), 0), head=(0, nod * .5 * math.sin(2 * w + 2), 0),
                feet=feet)


def walk(t):
    return gait(t, 4.0, 1.6, .75, 1.3, .18, 2.0, 2.5)


def run(t):
    """The burning gallop round the ring, about 21 m/s: big bounds, head low."""
    p = gait(t, 1.0, 21.0, .32, 2.4, .7, 3.5, 4, legs_lead=('HL', 'HR', 'FL', 'FR'))
    b = list(p['body'])
    b[4] -= 3                                     # leaning into the run
    p['body'] = tuple(b)
    p['neck'] = (p['neck'][0], p['neck'][1] + 10, 0)
    return p


def keys(t, table):
    """Poses at times [(seconds, pose)], eased between."""
    for (t0, p0), (t1, p1) in zip(table, table[1:]):
        if t <= t1:
            return blend(p0, p1, ease((t - t0) / max(t1 - t0, 1e-6)))
    return table[-1][1]


CROUCH = pose(body=(0, 0, -4.0, 0, 0, 0), neck=(0, 8, 0), head=(0, 4, 0))
THROWN = pose(body=(0, 0, -4.0, 0, 0, 20), neck=(0, 8, 8), head=(0, 4, 0))
# The rules: the hero slides off his RIGHT side in ThrowOff (roll + lowers the right).


def throw_off(t):
    return keys(t, [(0, IDLE), (1.1, CROUCH), (1.9, THROWN), (2.3, THROWN), (3.0, IDLE)])


def buck(t):
    """The dodgeable heave: 1 s wind-up readable from the back (head down, front legs planted, the rump sinks),
    then the rear kicks up and the board tips nose-down 22 degrees."""
    wind = pose(body=(0, 0, -.8, 0, 5, 0), neck=(0, 26, 0), head=(0, 10, 0))
    heave = pose(body=(0, 0, .9, 0, -22, 0), neck=(0, 30, 0), head=(0, 12, 0),
                 feet={'HL': foot('HL', 0, 1.6), 'HR': foot('HR', 0, 1.6)})
    return keys(t, [(0, IDLE), (1.0, wind), (1.35, heave), (1.8, heave), (3.0, IDLE)])


def stomp(t):
    """Rears up (wind-up 1 s), both front hooves slam at 1.3 s."""
    rear = pose(body=(-1.2, 0, 1.2, 0, 16, 0), neck=(0, -14, 0), head=(0, -8, 0),
                feet={'FL': foot('FL', 1.4, 3.2), 'FR': foot('FR', 1.4, 3.2)})
    slam = pose(body=(.6, 0, -.6, 0, -4, 0), neck=(0, 12, 0), head=(0, 6, 0), feet={'FL': foot('FL', 1.6), 'FR': foot('FR', 1.6)})
    return keys(t, [(0, IDLE), (1.0, rear), (1.3, slam), (1.8, slam), (2.4, IDLE)])


def sweep(t):
    """The antlers swing from his right to his left at head height: wind-up turned right 1 s, the swing to 1.4 s."""
    wind = pose(body=(0, 0, -.3, -6, 0, 2), neck=(-28, 10, -8), head=(-18, 6, -10))
    done = pose(body=(0, 0, -.3, 6, 0, -2), neck=(30, 10, 8), head=(20, 6, 10))
    return keys(t, [(0, IDLE), (1.0, wind), (1.4, done), (1.7, done), (2.2, IDLE)])


def rake(t):
    """2.4 s: he throws his head back; the antlers' beam passes over the front of the board, front to back, its lower
    edge about a metre over the moss (the hero jumps it). Wind-up: the head goes far down 1 s."""
    down = pose(body=(0, 0, -.4, 0, -3, 0), neck=(0, 30, 0), head=(0, 20, 0))
    back = pose(body=(0, 0, .2, 0, 5, 0), neck=(0, -48, 0), head=(0, -38, 0))
    return keys(t, [(0, IDLE), (1.0, down), (1.55, back), (1.85, back), (2.4, IDLE)])


def charge_wind(t):
    """1.2 s: head low, antlers forward, a front hoof scrapes the ground twice."""
    low = pose(body=(-.4, 0, -.6, 0, -4, 0), neck=(0, 30, 0), head=(0, 16, 0))
    scrape = math.sin(2 * math.pi * t / .6)
    p = keys(t, [(0, IDLE), (.3, low), (1.2, low)])
    f = dict(p['feet'])
    x, y, _ = LEGS['FR']['foot']
    f['FR'] = (x - 1.0 * scrape * ease(t / .3), y, max(0, .5 * math.sin(2 * math.pi * t / .6 + 1.5)) * ease(t / .3))
    p['feet'] = f
    return p


def charge(t):
    """The rush, looped .8 s; the rules move him. Head low."""
    p = gait(t, .8, 14.0, .35, 1.8, .5, 2.5, 3, legs_lead=('HL', 'HR', 'FL', 'FR'))
    b = list(p['body'])
    b[4] -= 4
    p['body'] = tuple(b)
    p['neck'] = (p['neck'][0], 30, 0)
    p['head'] = (0, 16, 0)
    return p


def roots(t):
    """3 s: rears high (1.2 s), slams both front hooves, holds while the roots break out of the ground (the forest's)."""
    rear = pose(body=(-1.6, 0, 1.8, 0, 22, 0), neck=(0, -20, 0), head=(0, -12, 0),
                feet={'FL': foot('FL', 1.6, 4.2), 'FR': foot('FR', 1.6, 4.2)})
    slam = pose(body=(.8, 0, -1.0, 0, -6, 0), neck=(0, 18, 0), head=(0, 10, 0), feet={'FL': foot('FL', 2.0), 'FR': foot('FR', 2.0)})
    return keys(t, [(0, IDLE), (1.2, rear), (1.5, slam), (2.3, slam), (3.0, IDLE)])


def burn(t):
    """1.5 s: a root burnt: he rears a little in pain and shakes his head (tilt kept small: the hero stands on him)."""
    hurt = pose(body=(0, 0, .3, 0, 5, -3), neck=(12, -16, 10), head=(10, -10, 12))
    return keys(t, [(0, IDLE), (.3, hurt), (.8, pose(body=(0, 0, .1, 0, 3, 3), neck=(-12, -10, -10), head=(-10, -6, -10))), (1.5, IDLE)])


def shiver(t):
    """1.6 s: the skin shakes, roll up to 5 degrees, the moss puffs spores (the forest's)."""
    p = idle(0)
    s = math.sin(2 * math.pi * t * 5) * 5 * math.sin(math.pi * t / 1.6)
    p['body'] = (0, 0, 0, 0, 0, s)
    p['neck'] = (s * 1.5, -4, s)
    return p


def flinch(t):
    hit = pose(body=(-.3, 0, -.2, 0, 3, 0), neck=(0, -10, 0), head=(0, -8, 0))
    return keys(t, [(0, IDLE), (.15, hit), (.8, IDLE)])


TIRED = pose(body=(0, 0, -1.4, 0, -3, 0), neck=(0, 26, 0), head=(0, 12, 0))


def tired(t):
    b = math.sin(2 * math.pi * t / 1.5)
    p = blend(TIRED, TIRED, 0)
    p['body'] = (0, 0, -1.4 + b * .25, 0, -3 + b, 0)
    p['neck'] = (0, 26 + b * 3, 0)
    return p


KNEEL = pose(body=(0, 0, -3.4, 0, -11, 0), neck=(0, 30, 0), head=(0, 14, 0),
             feet={'FL': foot('FL', 2.2), 'FR': foot('FR', 2.2)})


def knee(t):
    return keys(t, [(0, TIRED), (.5, pose(body=(0, 0, -2.0, 0, -6, 0), neck=(0, 28, 0), head=(0, 12, 0))), (2.0, KNEEL)])


def kneel(t):
    b = math.sin(2 * math.pi * t / 3)
    p = blend(KNEEL, KNEEL, 0)
    p['body'] = (0, 0, -3.4 + b * .1, 0, -11, 0)
    return p


def healed(t):
    """4 s: he shakes the ash off (a shiver from head to rump), lifts his head and looks round at the hero: he knows."""
    if t < 1.6:
        p = shiver(t)
        p['body'] = (0, 0, -.6 * ease(t / .4), 0, 0, p['body'][5])
        return blend(KNEEL, p, ease(t / .6))
    look = pose(neck=(34, -10, 0), head=(24, -6, 8))
    return keys(t - 1.6, [(0, pose(body=(0, 0, -.6, 0, 0, 0))), (1.2, look), (2.4, look)])


REST = sleep_pose()                               # healed, he lies again: board at 2.5 m, still


def lie_down(t):
    """3 s: from standing (the end of Healed) down to Rest, ending exactly in it."""
    end = healed(4.0)
    mid = pose(body=(0, 0, -4.5, 0, -2, 0), neck=(20, 10, 0), head=(10, 4, 0), feet={k: folded(k, -4.5, .5) for k in LEGS}, fall=.5)
    return keys(t, [(0, end), (1.4, mid), (3.0, REST)])


def rest(t):
    return REST


def turning(direction):
    def fn(t):
        """2 s: turns 90 degrees in place in four heavy steps (the root turns with the share the clip gives)."""
        k = ease(t / 2)
        p = walk(t * 2)
        p['body'] = (0, 0, p['body'][2], 0, p['body'][4], p['body'][5])
        return p
    return fn


CLIPS = {
    'Sleep': (6.0, True, sleep), 'Wake': (5.0, False, wake), 'Idle': (4.0, True, idle), 'Walk': (4.0, True, walk),
    'TurnL': (2.0, False, turning(1)), 'TurnR': (2.0, False, turning(-1)),
    'Buck': (3.0, False, buck), 'ThrowOff': (3.0, False, throw_off), 'Rake': (2.4, False, rake),
    'Stomp': (2.4, False, stomp), 'Sweep': (2.2, False, sweep), 'ChargeWind': (1.2, False, charge_wind),
    'Charge': (.8, True, charge), 'Roots': (3.0, False, roots), 'Burn': (1.5, False, burn), 'Shiver': (1.6, False, shiver),
    'Flinch': (.8, False, flinch), 'Run': (1.0, True, run), 'Tired': (3.0, True, tired), 'Knee': (2.0, False, knee),
    'Kneel': (3.0, True, kneel), 'Healed': (4.0, False, healed), 'LieDown': (3.0, False, lie_down), 'Rest': (2.0, True, rest),
}
# Blows: the share of the clip where the contact begins and ends (the rules' timing for hurt). Turns of the root a
# clip makes (TurnL/TurnR) are the rules': yaw degrees over the clip, eased.
BLOWS = {'Buck': (1.0 / 3.0, 1.8 / 3.0), 'ThrowOff': (1.9 / 3, 2.3 / 3), 'Rake': (1.0 / 2.4, 1.85 / 2.4),
         'Stomp': (1.3 / 2.4, 1.45 / 2.4), 'Sweep': (1.0 / 2.2, 1.4 / 2.2), 'Roots': (1.5 / 3, 2.3 / 3)}
ROOT_TURNS = {'TurnL': 90, 'TurnR': -90}


def root_track(name, t):
    """Where the clip moves his root, from where it stood at the clip's start: (ahead, up, yaw degrees)."""
    seconds = CLIPS[name][0]
    if name == 'Wake':
        return wake_root(t)
    if name in ROOT_TURNS:
        return (0.0, 0.0, ROOT_TURNS[name] * ease(t / seconds))
    return (0.0, 0.0, 0.0)


def frames_of(name):
    seconds, loop, fn = CLIPS[name]
    n = round(seconds * FPS)
    return [fn(min(i / FPS, seconds - 1e-6) if not loop else (i / FPS) % seconds) for i in range(n + 1)]


# --- the rules' numbers -------------------------------------------------------------------------------------------------
# The rules' frame: x ahead, y up, z to his right. A turn there is R = Ry(yaw) Rz(pitch) Rx(roll): yaw + turns him to
# his left, pitch + lifts the nose, roll + lowers his right side (the same senses as `turn` above).
SWAP = np.array(((1, 0, 0), (0, 0, 1), (0, -1, 0)))      # his frame -> the rules' frame


def to_rules(p, places=2):
    q = SWAP @ np.asarray(p, float)
    return [round(float(v), places) for v in q]


def angles(r):
    """(yaw, pitch, roll) in radians of a turn r given in his frame, as the rules compose them."""
    m = SWAP @ r @ SWAP.T                                 # Ry(yaw) Rz(pitch) Rx(roll) in the rules' frame
    pitch = math.asin(max(-1.0, min(1.0, m[1, 0])))
    yaw = math.atan2(-m[2, 0], m[0, 0])
    roll = math.atan2(-m[1, 2], m[1, 1])
    return yaw, pitch, roll


def rules_turn(yaw, pitch, roll):
    cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    ry = np.array(((cy, 0, sy), (0, 1, 0), (-sy, 0, cy)))
    rz = np.array(((cp, -sp, 0), (sp, cp, 0), (0, 0, 1)))
    rx = np.array(((1, 0, 0), (0, cr, -sr), (0, sr, cr)))
    return ry @ rz @ rx


def contacts(rows):
    """Each hoof's ground contacts [down, up] as shares of the clip, from its sole's height."""
    out = {}
    for k in LEGS:
        z = [r['legs'][k]['sole'][2] for r in rows]
        spans, start = [], None
        for i, h in enumerate(z):
            low = h < .05
            if low and start is None:
                start = i
            if not low and start is not None:
                spans.append([round(start / (len(z) - 1), 4), round(i / (len(z) - 1), 4)])
                start = None
        if start is not None:
            spans.append([round(start / (len(z) - 1), 4), 1.0])
        out[k] = spans
    return out


def pose_of(m, origin):
    """[x, y, z, yaw, pitch, roll] of a rigid part: where its rest point `origin` went, and its turn."""
    return to_rules(apply(m, origin)) + [round(a, 4) for a in angles(m[:3, :3])]


def clip_numbers(name):
    seconds, loop, _ = CLIPS[name]
    rows = [solve(p) for p in frames_of(name)]
    n = len(rows) - 1
    track = [root_track(name, i / n * seconds) for i in range(n + 1)]
    board = [pose_of(s['body'], BOARD['centre']) for s in rows]
    head = [pose_of(s['head'], HEAD) for s in rows]
    antlers = {k: [pose_of(s['antlers'][k], ANTLERS[k]['root']) for s in rows] for k in ('L', 'R')}
    hooves = [sum((to_rules(s['legs'][k]['sole']) for k in LEGS), []) for s in rows]
    # Every derived point checked against the solved skeleton: what sample() rebuilds is what the bones do.
    worst = 0.0
    centre = np.asarray(BOARD['centre'], float)
    for s, b, h in zip(rows, board, head):
        rb, rh = rules_turn(*b[3:]), rules_turn(*h[3:])
        for u, w, up in ROOTS.values():
            local = np.array((u, w, up + ROOT_TALL * .5))
            want = SWAP @ apply(s['body'], centre + local)
            worst = max(worst, np.linalg.norm(np.array(b[:3]) + rb @ (SWAP @ local) - want))
    for i, s in enumerate(rows):
        for k in ('L', 'R'):
            a = antlers[k][i]
            p = np.asarray(ANTLERS[k]['tip'], float)
            ra = rules_turn(*a[3:])
            worst = max(worst, np.linalg.norm(np.array(a[:3]) + ra @ (SWAP @ (p - ANTLERS[k]['root'])) - SWAP @ apply(s['antlers'][k], p)))
    assert worst < .03, f'{name}: rebuilt points off by {worst:.3f} m'
    tilt = max(max(abs(b[4]), abs(b[5])) for b in board)
    root = [[round(a, 2), round(u, 2), 0, round(math.radians(y), 4)] for a, u, y in track]
    return dict(seconds=seconds, loop=loop, root=root, board=board, head=head, antlerL=antlers['L'], antlerR=antlers['R'], hooves=hooves,
                contacts=contacts(rows), tilt=round(math.degrees(tilt), 1),
                **({'blow': [round(x, 4) for x in BLOWS[name]]} if name in BLOWS else {}),
                **({'turn': ROOT_TURNS[name]} if name in ROOT_TURNS else {}))


JS_HEAD = """// GENERATED by {source} (tools/antler.py runs it when it builds public/antler.glb). Do not edit by hand:
// change the motion there and run it again. isle-forest reads it; public/antler.glb plays the same poses.
//
// Old Antler's moving ground and his reach, per clip, sampled {fps} times a second.
// Frame: his own, in metres, relative to his root (the point on his feet's ground under his middle): x ahead, y up,
// z to his right. To the world: turn by his yaw about y, then add his root's place.
// A turn is R = Ry(yaw) Rz(pitch) Rx(roll), radians: yaw + turns him to his left, pitch + lifts the nose, roll + lowers
// his right side.
// - board[i] = [x, y, z, yaw, pitch, roll]: the centre of the board's top and its turn. A point given in the board's
//   own frame (u ahead, n up, w right, from its centre) is at centre + R (u, n, w). The walkable board is the rectangle
//   of half sizes PLACES.board.half with its corners rounded by PLACES.board.corner; the drawn moss lies within
//   PLACES.board.gap metres of its plane everywhere on it, in every frame. Past it a rim of PLACES.board.rim metres
//   is picture only: there the moss falls away.
//   PLACES.roots (their middle), .torches (the flame) and .bowl are in the board's frame: they ride on it.
// - head[i] = [x, y, z, yaw, pitch, roll]: the head's joint and its turn; PLACES.muzzle is in the head's frame.
// - antlerL[i], antlerR[i]: each antler's root and turn (they fall outward when he sleeps); PLACES.tips and .beams
//   (each blade's lower edge, inner and outer end: Rake, Sweep) are in that antler's frame: antler + R (point).
// - hooves[i] = the four soles, x y z each, in the order of PLACES.legs (FL FR HL HR); contacts[leg] = [[down, up]]
//   shares of the clip while that hoof stands (stamps, dust, hurt).
// - root[i] = [x, y, z, yaw]: where the clip itself moves his root, from where it stood at the clip's start, in that
//   start frame (Wake climbs out of the bed; TurnL/TurnR turn). Everything else is relative to the root at the same
//   sample. Walk, Charge and Run stay in place: the rules move him (made for 1.6, 14 and 21 m/s).
// - blow = [begin, end] shares while the contact of a blow lasts; turn = degrees the root turns over the clip;
//   tilt = the largest pitch or roll of the board in the clip, in degrees.
// Between samples: sample(clip, seconds) takes places linearly and turns by the shortest angle; it also returns the
// roots, torches, bowl, muzzle, tips and beams already placed.
"""

JS_BODY = """const lerp = (a, b, t) => a + (b - a) * t;
const angle = (a, b, t) => a + (((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * t;
const part = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), angle(a[3], b[3], t), angle(a[4], b[4], t), angle(a[5], b[5], t)];

/** Ry(yaw) Rz(pitch) Rx(roll) of pose `p` applied to point `v`, then moved to the pose's place. */
export function place(p, v) {
  const [x, y, z, yaw, pitch, roll] = p;
  const cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const y1 = v[1] * cr - v[2] * sr, z1 = v[1] * sr + v[2] * cr;
  const x2 = v[0] * cp - y1 * sp, y2 = v[0] * sp + y1 * cp;
  return [x + x2 * cy + z1 * sy, y + y2, z - x2 * sy + z1 * cy];
}

/** Everything of clip `name` at `seconds` (looped clips wrap, the others hold their last pose). */
export function sample(name, seconds) {
  const c = CLIPS[name];
  if (!c) throw new Error(`Old Antler has no clip ${name}`);
  const n = c.board.length - 1;
  const s = c.loop ? ((seconds % c.seconds) + c.seconds) % c.seconds : Math.min(Math.max(seconds, 0), c.seconds);
  const f = s / c.seconds * n, i = Math.min(Math.floor(f), n - 1), t = f - i;
  const board = part(c.board[i], c.board[i + 1], t), head = part(c.head[i], c.head[i + 1], t);
  const antler = { L: part(c.antlerL[i], c.antlerL[i + 1], t), R: part(c.antlerR[i], c.antlerR[i + 1], t) };
  const r0 = c.root[i], r1 = c.root[i + 1];
  const on = v => place(board, v), at = v => place(head, v);
  return {
    share: s / c.seconds,
    root: [lerp(r0[0], r1[0], t), lerp(r0[1], r1[1], t), lerp(r0[2], r1[2], t), angle(r0[3], r1[3], t)],
    board, head,
    hooves: PLACES.legs.map((_, k) => [0, 1, 2].map(j => lerp(c.hooves[i][k * 3 + j], c.hooves[i + 1][k * 3 + j], t))),
    roots: Object.fromEntries(Object.entries(PLACES.roots).map(([k, v]) => [k, on(v)])),
    torches: Object.fromEntries(Object.entries(PLACES.torches).map(([k, v]) => [k, on(v)])),
    bowl: on(PLACES.bowl), muzzle: at(PLACES.muzzle),
    antlers: antler,
    tips: { L: place(antler.L, PLACES.tips.L), R: place(antler.R, PLACES.tips.R) },
    beams: { L: PLACES.beams.L.map(v => place(antler.L, v)), R: PLACES.beams.R.map(v => place(antler.R, v)) }
  };
}
"""


def write_js(path, gap=BOARD_GAP, source='tools/antler_motion.py'):
    clips = {name: clip_numbers(name) for name in CLIPS}
    rel = lambda p: to_rules(np.asarray(p, float) - HEAD)
    places = dict(
        board=dict(half=[BOARD['half'][0], BOARD['half'][1]], corner=BOARD['corner'], rim=BOARD['rim'], gap=gap),
        roots={k: to_rules((v[0], v[1], ROOT_TALL * .5)) for k, v in ROOTS.items()}, rootTall=ROOT_TALL,
        torches={k: to_rules(v) for k, v in TORCHES.items()}, bowl=to_rules(BOWL),
        muzzle=rel(MUZZLE),
        tips={k: to_rules(np.asarray(ANTLERS[k]['tip'], float) - ANTLERS[k]['root']) for k in ('L', 'R')},
        beams={k: [to_rules(np.asarray(q, float) - ANTLERS[k]['root']) for q in ANTLERS[k]['low']] for k in ('L', 'R')},
        legs=list(LEGS))
    text = JS_HEAD.format(source=source, fps=FPS) + '\n'
    text += 'export const PLACES = ' + json.dumps(places, separators=(',', ':')) + ';\n\n'
    text += 'export const CLIPS = ' + json.dumps(clips, separators=(',', ':')) + ';\n\n' + JS_BODY
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    print('WROTE', path, {k: v['tilt'] for k, v in clips.items()})


if __name__ == '__main__' and 'bpy' not in sys.modules:
    write_js(sys.argv[1])
