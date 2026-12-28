// Bodies that act in the story's scenes: after the clip has posed a hero, an act places his hips, bends and turns his
// spine, plants his feet (a knee on the stone) and lays his hands where they belong: on the boy's shoulder or cheek,
// under the blade, on the chest at the push. Legs and arms reach by two-bone IK, so a palm really lies on the other's
// shoulder wherever the scene stands them. Every act breathes. Distances are metres, angles degrees, in the hero's own
// frame: +Z ahead, +X to his left, +Y up, the origin between his feet.
import * as THREE from 'three';

/** Acts that need their own clip under them, not the scene's: [clip, moment]. A fall acted upright, not head-first. */
export const ACT_CLIPS = { FallReach: ['JumpIdle', .5] };

// The gesture of each voiced line for its speaker (lane story's table of feelings; the farewell's lines are acted by
// the scene itself, sacrifice.js). A gesture plays over the idle while the hero stands, never over a fight or a run.
// The King has no body acts: his face says it (king.js).
export const LINE_GESTURES = {
  open1: 'Breath', open2: 'Point', open3: 'HandShoulder', afraid: 'Clench', close: 'HandShoulder', shades: 'Point',
  breath: 'Breath', more: 'Point', dawn: 'Breath', moving: 'Point', stolen: 'Clench', rest: 'Breath', getup: 'Clench',
  notyet: 'Shake', climb: 'Point', never: 'Clench', fall: 'Plead', cannot: 'Clench', gave: 'Breath', shard: 'Breath',
  light: 'LookBack', bring: 'Clench'
};

/** The heroes who can act, by name, for each other's hands (one registry for the game and the lab). */
export const actors = globalThis.__actors ??= {};

const D = Math.PI / 180;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const ease = t => t * t * (3 - 2 * t);
const X = new THREE.Vector3(1, 0, 0);
// How far each joint bends in a closed hand, degrees, from the knuckle out (the last bone of a finger is its tip).
const CURL = { finger: [72, 92, 60], thumb: [15, 32, 26] };
// The acting hero's frame, for the poses: a point given in his frame, in the world.
let local = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = t => Math.max(0, Math.min(1, t));

/** Turn a bone by `angle` about `axis` (world) keeping its children with it. */
function turnWorld(bone, axis, angle) {
  if (!angle) return;
  bone.getWorldQuaternion(q2).premultiply(q3.setFromAxisAngle(axis, angle));
  bone.parent.getWorldQuaternion(q1).invert();
  bone.quaternion.copy(q1.multiply(q2));
  bone.updateMatrixWorld(true);
}

/** Turn a bone so the direction `from` (world) becomes `to`, by a share k. */
function aimWorld(bone, from, to, k = 1) {
  q3.setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
  if (k < 1) q3.slerp(q1.identity(), 1 - k);
  bone.getWorldQuaternion(q2).premultiply(q3);
  bone.parent.getWorldQuaternion(q1).invert();
  bone.quaternion.copy(q1.multiply(q2));
  bone.updateMatrixWorld(true);
}

/**
 * Two-bone IK: upper, lower and end bones (hip, knee, foot or shoulder, elbow, wrist) so the end reaches `target`
 * (world), the middle joint bending toward `pole` (world). k: how much of the way, 0..1.
 */
function reach(upper, lower, end, target, pole, k = 1) {
  if (k <= 0) return;
  const a0 = upper.getWorldPosition(new THREE.Vector3()), b0 = lower.getWorldPosition(new THREE.Vector3()), c0 = end.getWorldPosition(new THREE.Vector3());
  const a = a0.distanceTo(b0), b = b0.distanceTo(c0);
  // Partly: aim at a point between where the hand is and where it should be.
  const goal = c0.clone().lerp(target, k);
  const t = goal.clone().sub(a0), d = THREE.MathUtils.clamp(t.length(), Math.abs(a - b) + 1e-4, a + b - 1e-4);
  const dir = t.normalize();
  const side = pole.clone().sub(a0);
  side.sub(dir.clone().multiplyScalar(side.dot(dir)));
  if (side.lengthSq() < 1e-8) side.copy(b0).sub(a0).sub(dir.clone().multiplyScalar(b0.clone().sub(a0).dot(dir)));
  side.normalize();
  const cos = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
  const mid = a0.clone().addScaledVector(dir, cos * a).addScaledVector(side, Math.sqrt(1 - cos * cos) * a);
  aimWorld(upper, b0.clone().sub(a0), mid.clone().sub(a0));
  const b1 = lower.getWorldPosition(new THREE.Vector3()), c1 = end.getWorldPosition(new THREE.Vector3());
  aimWorld(lower, c1.clone().sub(b1), a0.clone().addScaledVector(dir, d).sub(b1));
}

/**
 * name: 'keeper' or 'tavi'. bones: by full name. frame: the hero's group (yaw, at his feet). Returns the actor.
 */
export function makeActor(name, bones, frame) {
  const pick = n => bones[`mixamorig${n}`];
  const hips = pick('Hips'), spine = [pick('Spine'), pick('Spine1'), pick('Spine2')], neck = pick('Neck'), head = pick('Head');
  const leg = s => [pick(`${s}UpLeg`), pick(`${s}Leg`), pick(`${s}Foot`)], arm = s => [pick(`${s}Arm`), pick(`${s}ForeArm`), pick(`${s}Hand`)];
  // Measured once in the first frame the actor acts: how high his hips stand, how long his thigh and shin are.
  let size = null;
  const own = (x, y, z) => frame.localToWorld(new THREE.Vector3(x, y, z));
  const axis = (x, y, z) => new THREE.Vector3(x, y, z).transformDirection(frame.matrixWorld);
  let clock = 0, weight = 0, last = null;
  // What this actor changed last frame: a posed scene may not set those bones again, so the change is taken off first.
  // The fingers as the model was made (open): a hand that touches opens to them.
  const fingers = side => Object.entries(bones).filter(([n]) => n.startsWith(`mixamorig${side}Hand`) && n !== `mixamorig${side}Hand`)
    .map(([n, b]) => ({ bone: b, open: b.quaternion.clone(), bend: CURL[/Thumb/.test(n) ? 'thumb' : 'finger'][+n.slice(-1) - 1] ?? 0 }));
  const open = { L: fingers('Left'), R: fingers('Right') };
  const touched = [...open.L.map(f => f.bone), ...open.R.map(f => f.bone), hips, ...spine, neck, head, ...leg('Left'), ...leg('Right'), ...arm('Left'), ...arm('Right')].filter(Boolean)
    .map(bone => ({ bone, base: new THREE.Quaternion(), applied: null, at: new THREE.Vector3(), placed: null }));

  function measure() {
    frame.updateMatrixWorld(true);
    const at = b => frame.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
    const [up, knee, foot] = leg('Left');
    size = { hip: at(hips).y, thigh: at(up).distanceTo(at(knee)), shin: at(knee).distanceTo(at(foot)), width: Math.abs(at(leg('Left')[0]).x - at(leg('Right')[0]).x) };
  }

  let gestureNow = null;
  const actor = actors[name] = {
    name, bones,
    /** A line's gesture for about `seconds` (LINE_GESTURES), with whom he speaks. */
    gesture(kind, seconds = 2.5, partner = null) { gestureNow = kind ? { name: kind, t: 0, until: seconds + .4, partner, hands: {}, who: name } : null; },
    /** The gesture's act this frame, or null: only while he stands free (no scene, no fight, no run). */
    gestureAct(dt, free) {
      if (!gestureNow) return null;
      gestureNow.t += dt;
      if (gestureNow.t > gestureNow.until) { gestureNow = null; return null; }
      return free ? gestureNow : null;
    },
    /** Where a part of this hero is now, in the world: 'head', 'chest', 'shoulderL', 'shoulderR', 'handL', 'handR'. */
    point(part) {
      const b = { head, chest: spine[2], shoulderL: pick('LeftArm'), shoulderR: pick('RightArm'), handL: pick('LeftHand'), handR: pick('RightHand'), neck }[part];
      return b ? b.getWorldPosition(new THREE.Vector3()) : null;
    },
    /**
     * After the clip: play `act` ({ name, t seconds into it, partner, hands }) or nothing. dt: seconds. A new act
     * blends in over a third of a second; no act blends out.
     */
    apply(act, dt) {
      for (const t of touched) {
        if (t.applied && t.bone.quaternion.equals(t.applied)) t.bone.quaternion.copy(t.base);
        if (t.placed && t.bone.position.equals(t.placed)) t.bone.position.copy(t.at);
        t.applied = t.placed = null;
      }
      clock += dt;
      const want = act ? 1 : 0;
      weight += (want - weight) * clamp01(dt * 6);
      if (weight < .002) { weight = 0; return; }
      const doing = act ?? last;
      last = doing;
      if (!doing) return;
      size ??= (measure(), size);
      frame.updateMatrixWorld(true);
      local = own;
      const pose = POSES[doing.name]?.(doing, size, actors[doing.partner] ?? null, clock);
      if (!pose) return;
      for (const t of touched) { t.base.copy(t.bone.quaternion); t.at.copy(t.bone.position); }
      const w = weight;
      // Hips: lowered, moved and turned in his frame.
      if (pose.hips) {
        const h = hips.getWorldPosition(v1), want = local(...pose.hips.at);
        h.lerp(want, w);
        hips.parent.worldToLocal(h);
        hips.position.copy(h);
        hips.updateMatrixWorld(true);
        // The turn first, then the lean about his own side as turned: a lean back stays a lean back after a half turn.
        const yaw = (pose.hips.yaw ?? 0) * D * w;
        if (yaw) turnWorld(hips, axis(0, 1, 0), yaw);
        if (pose.hips.pitch) turnWorld(hips, axis(...new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).toArray()), pose.hips.pitch * D * w);
      }
      // The spine: the bend and the turn spread over its three bones; breath in the chest.
      const breath = Math.sin(clock * (pose.breath ?? 1.3) * Math.PI * 2 / 4) * (pose.breathDepth ?? 1.2);
      const [pitch = 0, yaw = 0, roll = 0] = pose.spine ?? [];
      for (let i = 0; i < 3; i++) {
        const b = spine[i];
        if (!b) continue;
        turnWorld(b, axis(1, 0, 0), ((pitch + (i === 2 ? breath : 0)) / 3) * D * w);
        turnWorld(b, axis(0, 1, 0), (yaw / 3) * D * w);
        turnWorld(b, axis(0, 0, 1), (roll / 3) * D * w);
      }
      // Legs and arms reach their targets.
      for (const [side, s] of [['L', 'Left'], ['R', 'Right']]) {
        const l = pose.legs?.[side];
        if (l) reach(...leg(s), local(...l.foot), local(...l.knee), w);
        const a = pose.arms?.[side];
        if (a) {
          reach(...arm(s), a.hand.isVector3 ? a.hand : local(...a.hand), a.elbow.isVector3 ? a.elbow : local(...a.elbow), w * (a.k ?? 1));
          // An open hand, a little curled: it lies on a shoulder, a cheek, the back of a hand.
          for (const f of open[side]) f.bone.quaternion.slerp(f.open, .8 * w * (a.k ?? 1));
          // A hand that holds: each joint bends about its own x (the rig's fingers point along +y, the palm at -z).
          const curl = (a.curl ?? 0) * w * (a.k ?? 1);
          if (curl > .001) for (const f of open[side]) if (f.bend) f.bone.quaternion.multiply(q3.setFromAxisAngle(X, -f.bend * D * curl));
        }
      }
      if (pose.head && head) turnWorld(head, axis(0, 1, 0), pose.head[1] * D * w), turnWorld(head, axis(1, 0, 0), pose.head[0] * D * w);
      for (const t of touched) { t.applied = t.bone.quaternion.clone(); t.placed = t.bone.position.clone(); }
    }
  };
  return actor;
}

// The acts. Each gives, for its moment, where the hips stand ([x, y, z] in his frame), how the spine bends ([pitch
// forward +, yaw to his left +, roll]), where the feet and knees go, where the hands go (a world point on the partner,
// or a point in his frame) and toward what the elbows bend.
const POSES = {
  // One knee down (the right), the left foot planted ahead, the torso upright and turned to the boy; the left hand on
  // the boy's shoulder (or his cheek, for "Look at me"); the right on his own knee, or giving the blade.
  KneelTalk(act, s, partner, clock) {
    const hipY = s.thigh * 1.02 + s.shin * .08;
    const pose = {
      hips: { at: [0, hipY, -.02], pitch: -4 },
      spine: [6, 8, 0],
      legs: {
        R: { foot: [-s.width * .5, .04, -s.shin * .95], knee: [-s.width * .5, 0, .4] },
        L: { foot: [s.width * .55, .02, s.thigh * .95], knee: [s.width * .6, hipY + .5, s.thigh * 1.4] }
      },
      arms: {
        R: { hand: [-s.width * .2, hipY * .95, s.thigh * .85], elbow: [-.6, hipY, -.2] }
      }
    };
    // No touch named: the left hand rests on his own raised knee, low, the boy's face clean.
    if (!act.hands?.L) pose.arms.L = { hand: [s.width * .5, s.shin * 1.05, s.thigh * .8], elbow: [.6, hipY, -.2] };
    else if (partner && act.hands.L !== 'give') {
      const touch = act.hands.L;
      // The cheek: the IK takes the wrist, and the fingers reach a hand's length past it. So the wrist goes behind and
      // under the boy's ear: the palm lies there, the fingers along his jaw to the cheekbone; mouth and eyes free.
      const side = touch === 'cheek' ? partner.point('shoulderR').sub(partner.point('shoulderL')).setY(0).normalize() : null;
      const at = touch === 'cheek' ? partner.point('head').addScaledVector(side, .085).addScaledVector(ahead(partner), -.07).add(v4.set(0, -.075, 0))
        : partner.point(touch);
      // The elbow low and out: the forearm rises from below at the side of his face, never across his chin.
      const low = touch === 'cheek' ? local(.75, hipY * .5, .25) : local(.7, hipY * 1.1, .1);
      if (at) pose.arms.L = { hand: at.clone().add(v5.set(0, .03, 0)), elbow: low, k: ease(clamp01((act.t - .2) / .6)) };
    }
    if (partner) {
      // Giving the blade: his hands come over the backs of the boy's hands, which hold it; elbows low and in, so the
      // four hands and the blade read in the middle and his forearms do not fill the picture.
      for (const [side, part, x] of [['L', 'handR', .3], ['R', 'handL', -.3]]) {
        if (act.hands?.[side] !== 'give') continue;
        // Once there his fingers fold round the boy's, a little, as the boy's close round the hilt.
        pose.arms[side] = { hand: partner.point(part).add(v5.set(0, .045, 0)), elbow: local(x, hipY * .45, .05), k: ease(clamp01((act.t - .2) / .7)),
          curl: .45 * ease(clamp01((act.t - .9) / 1)) };
      }
    }
    return pose;
  },
  // Kneeling, both hands on the boy's shoulders: the cloak laid round him.
  KneelCloak(act, s, partner) {
    const pose = POSES.KneelTalk({ ...act, hands: {} }, s, null);
    pose.spine = [10, 4, 0];
    if (partner) {
      // First both hands at the clasp at the boy's throat, then they lie on his shoulders and smooth the cloth.
      const k = ease(clamp01(act.t / .6)), down = ease(clamp01((act.t - 1.1) / .5));
      const clasp = partner.point('neck').lerp(partner.point('chest'), .35);
      for (const [side, part, x, aside] of [['L', 'shoulderR', .8, -.03], ['R', 'shoulderL', -.8, .03]]) {
        const hand = clasp.clone().add(axis3(partner, aside)).lerp(partner.point(part).add(v5.set(0, .04, 0)), down);
        pose.arms[side] = { hand, elbow: local(x, pose.hips.at[1] * 1.2, .1), k };
      }
    }
    return pose;
  },
  // From the knee to his feet over a second and a half, the hands leaving the boy.
  StandUp(act, s, partner) {
    const k = ease(clamp01(act.t / 1.5)), kneel = POSES.KneelTalk({ ...act, t: 0, hands: {} }, s, null);
    const hipY = kneel.hips.at[1] + (s.hip - kneel.hips.at[1]) * k;
    return {
      hips: { at: [0, hipY, 0], pitch: -4 * (1 - k) },
      spine: [6 * (1 - k) + 4 * Math.sin(Math.PI * k), 8 * (1 - k), 0],
      legs: {
        R: { foot: [-s.width * .5, .04 + .0 * k, -s.shin * .95 * (1 - k)], knee: [-s.width * .5, hipY * .5, .5] },
        L: { foot: [s.width * .55, .02, s.thigh * .95 * (1 - k) + .05 * k], knee: [s.width * .6, hipY, 1] }
      }
    };
  },
  // Standing before the boy, his palms on the boy's chest, the elbows bent: it is he who will push, and why.
  HandsChest(act, s, partner) {
    const pose = POSES.Push({ ...act, t: 0 }, s, partner);
    pose.spine = [8, 0, 0];
    for (const a of Object.values(pose.arms)) a.k = ease(clamp01(act.t / .5));
    return pose;
  },
  // Both palms on the boy's chest, a step, the arms long.
  Push(act, s, partner) {
    const step = ease(clamp01(act.t / .25)), long = ease(clamp01((act.t - .1) / .3));
    const pose = {
      hips: { at: [0, s.hip * (1 - .06 * step), .12 * step] },
      spine: [10 + 8 * long, 0, 0],
      legs: {
        L: { foot: [s.width * .5, .02, .35 * step], knee: [s.width * .5, s.hip, 1] },
        R: { foot: [-s.width * .5, .02, -.15 * step], knee: [-s.width * .5, s.hip, 1] }
      },
      arms: {}
    };
    if (partner) {
      const chest = partner.point('chest');
      // The wrists a hand's length before his chest: the palms and fingers lie on it, never in it or through his back.
      for (const [side, x] of [['L', .09], ['R', -.09]]) {
        const hand = chest.clone().add(axis3(partner, x)).addScaledVector(ahead(partner), .11);
        pose.arms[side] = { hand, elbow: local(side === 'L' ? .5 : -.5, s.hip * 1.1, 0), k: 1 };
      }
    }
    return pose;
  },
  // Arms round the King's claws, bare, holding: his forearms reach for the King's hands as they come down.
  HoldKing(act, s, partner) {
    const pose = {
      spine: [14, 0, 0],
      hips: { at: [0, s.hip * .96, 0] },
      arms: { L: { hand: [.08, s.hip * 1.35, .42], elbow: [.6, s.hip * 1.2, .1] }, R: { hand: [-.08, s.hip * 1.3, .45], elbow: [-.6, s.hip * 1.2, .1] } }
    };
    if (partner) {
      const k = ease(clamp01((act.t - .3) / .8));
      for (const [side, part, x] of [['L', 'handR', .6], ['R', 'handL', -.6]]) {
        const at = partner.point(part);
        if (at) pose.arms[side] = { hand: at, elbow: local(x, s.hip * 1.1, .1), k };
      }
    }
    return pose;
  },
  // Tavi: standing, looking up at his master; his weight back a little; his hands before him (under the cloak, never
  // behind him through it).
  ListenLook(act, s) {
    return { spine: [-6, 0, 0], hips: { at: [0, s.hip, -.02] }, arms: handsBefore(s) };
  },
  // "No! I can't!": the head shakes, he steps back.
  ShakeHead(act, s) {
    const shake = Math.sin(act.t * 2 * Math.PI * 2.6) * 22 * Math.max(0, 1 - act.t / 1.6);
    const back = ease(clamp01(act.t / .6));
    return {
      spine: [-8 * back, 0, 0], head: [0, shake],
      hips: { at: [0, s.hip * (1 - .03 * back), -.18 * back] },
      legs: { R: { foot: [-s.width * .5, .02, -.28 * back], knee: [-s.width * .5, s.hip, 1] }, L: { foot: [s.width * .5, .02, -.05 * back], knee: [s.width * .5, s.hip, 1] } },
      arms: handsBefore(s, -.18 * back, .1 * back)
    };
  },
  // Both hands under the blade, held out before his chest.
  // His fingers close round the hilt over a second as the Keeper's hands close over them (card 14), then hold.
  TakeBlade(act, s, partner) {
    const k = ease(clamp01(act.t / .6)), curl = ease(clamp01((act.t - .75) / 1));
    return {
      spine: [6, 0, 0],
      arms: {
        L: { hand: [.06, s.hip * 1.05, .22], elbow: [.35, s.hip * .85, -.1], k, curl },
        R: { hand: [-.06, s.hip * 1.05, .22], elbow: [-.35, s.hip * .85, -.1], k, curl }
      }
    };
  },
  // Between his master and the King: feet planted wide, chest out to the King, the right arm flung wide to shield, the
  // left hand holding the lantern up and forward; a small tremble in the shoulders (he is twelve, and afraid).
  BraveBetween(act, s, partner, clock) {
    const k = ease(clamp01(act.t / .35)), tremble = Math.sin(clock * 23) * .8 * k;
    const pose = {
      hips: { at: [0, s.hip * (1 - .05 * k), .02 * k] },
      spine: [-7 * k + tremble * .3, 0, tremble * .2],
      legs: {
        L: { foot: [s.width * 1.05 * k + s.width * .5 * (1 - k), .02, .1 * k], knee: [s.width * 1.4, s.hip, 1] },
        R: { foot: [-s.width * 1.05 * k - s.width * .5 * (1 - k), .02, -.08 * k], knee: [-s.width * 1.4, s.hip, 1] }
      },
      arms: {
        // Seen small from the front (shot 12), the shape must read: both arms clearly away from the body, a wide Y.
        R: { hand: [-s.hip * 1.05, s.hip * 1.6, .08], elbow: [-s.hip * .6, s.hip * 1.75, -.25], k },
        L: { hand: [s.hip * .8, s.hip * 1.8, s.hip * .35], elbow: [s.hip * .7, s.hip * 1.45, -.15], k }
      },
      head: [-4 * k, 0]
    };
    return pose;
  },
  // Falling from the edge (card 17): turned to face the eye below (south), back down but leaning so the head is higher
  // than the hips (about 35 degrees from flat), the face tipped down toward the eye; the right arm reaches up to his
  // master on the edge, the left is flung out, the legs trail; a slow tumble. In the rules he faces north (fz -1).
  FallReach(act, s, partner, clock) {
    const k = ease(clamp01(act.t / .4)), tumble = Math.sin(clock * 1.7) * 6 * k;
    // A slow roll (story lane, card 17): from .67 s to 2 s his chest and face turn down toward the eye below and south,
    // his eyes up on his master past his own reaching hand; from 2.5 s he rolls back to back-down as he drops away.
    const roll = ease(clamp01((act.t - .67) / 1.33)) * (1 - ease(clamp01((act.t - 2.5) / .7)));
    const pose = {
      hips: { at: [0, s.hip, 0], pitch: (-55 + 95 * roll) * k, yaw: 180 * k },
      spine: [(-6 + 10 * roll) * k, 0, tumble],
      head: [(32 - 62 * roll) * k, 24 * (1 - roll) * k],
      legs: {
        L: { foot: [s.width * .6, s.hip * .75, -s.hip * .85], knee: [s.width * .9, s.hip * 1.4, -s.hip * .3] },
        R: { foot: [-s.width * .4, s.hip * .55, -s.hip * .95], knee: [-s.width * .7, s.hip * 1.3, -s.hip * .4] }
      },
      arms: { L: { hand: [-s.hip * 1.1, s.hip * 1.15, -.1], elbow: [-s.hip * .7, s.hip * 1.5, .1], k } }
    };
    if (partner) {
      const up = partner.point('head');
      if (up) pose.arms.R = { hand: up, elbow: local(s.hip * .6, s.hip * 2, .3), k: .85 * k };
    }
    return pose;
  },
  // Gestures for the lines (LINE_GESTURES): short, over the idle, readable in the play camera.
  // The right arm points ahead and a little up: there, that way.
  // Ahead, never at the partner: "up there", "so many", "it's moving" all point away from the one he speaks to. With
  // the free hand: the Keeper's right holds his weapon, Tavi's left his lantern.
  Point(act, s) {
    const k = ease(clamp01(act.t / .3)) * (1 - ease(clamp01((act.t - act.until + .5) / .5))), m = act.who === 'keeper' ? -1 : 1;
    const arm = { hand: [-m * s.hip * .25, s.hip * 1.55, s.hip * .9], elbow: [-m * s.hip * .7, s.hip * 1.2, 0], k: .9 * k };
    return { spine: [-3 * k, -6 * m * k, 0], arms: act.who === 'keeper' ? { L: arm } : { R: arm } };
  },
  // No, in play: the head alone shakes and the chest draws back a little; the hands keep what they hold.
  Shake(act, s) {
    const shake = Math.sin(act.t * 2 * Math.PI * 2.2) * 16 * Math.max(0, 1 - act.t / 1.4);
    const back = ease(clamp01(act.t / .4)) * (1 - ease(clamp01((act.t - act.until + .5) / .5)));
    return { spine: [-5 * back, 0, 0], head: [0, shake] };
  },
  // Both open hands before his chest, the body leaning in: please.
  Plead(act, s) {
    const k = ease(clamp01(act.t / .35)) * (1 - ease(clamp01((act.t - act.until + .5) / .5)));
    return { spine: [9 * k, 0, 0], arms: {
      L: { hand: [s.width * .55, s.hip * 1.25, s.hip * .45], elbow: [s.width * 1.6, s.hip * .95, 0], k },
      R: { hand: [-s.width * .55, s.hip * 1.25, s.hip * .45], elbow: [-s.width * 1.6, s.hip * .95, 0], k } } };
  },
  // Fists at his sides, shoulders up, a little forward: holding it in.
  Clench(act, s) {
    const k = ease(clamp01(act.t / .25)) * (1 - ease(clamp01((act.t - act.until + .5) / .5)));
    return { spine: [5 * k, 0, 0], arms: {
      L: { hand: [s.width * 1.1, s.hip * .95, .06], elbow: [s.width * 1.8, s.hip * 1.2, -.2], k: .8 * k },
      R: { hand: [-s.width * 1.1, s.hip * .95, .06], elbow: [-s.width * 1.8, s.hip * 1.2, -.2], k: .8 * k } } };
  },
  // A look over the shoulder, back where he came from.
  LookBack(act, s) {
    const k = ease(clamp01(act.t / .4)) * (1 - ease(clamp01((act.t - act.until + .6) / .6)));
    return { spine: [0, 18 * k, 0], head: [-4 * k, 45 * k] };
  },
  // A deep breath: the chest rises and settles.
  Breath(act, s) {
    const k = Math.sin(Math.PI * clamp01(act.t / Math.min(2.2, act.until)));
    return { spine: [-6 * k, 0, 0], breathDepth: 2.5 };
  },
  // A hand on the other's shoulder, standing.
  HandShoulder(act, s, partner) {
    const k = ease(clamp01(act.t / .4)) * (1 - ease(clamp01((act.t - act.until + .5) / .5)));
    const at = partner?.point('shoulderR');
    // Only within an arm's reach of his own shoulder; farther, a hand flung into the air says nothing: a breath instead.
    if (!at || at.distanceTo(local(s.width * .9, s.hip * 1.45, 0)) > s.hip * .85) return POSES.Breath(act, s);
    return { spine: [4 * k, 0, 0], arms: { L: { hand: at.add(v5.set(0, .04, 0)), elbow: [s.hip * .7, s.hip * 1.1, .1], k } } };
  },
  // The Keeper at the fallen guardian's head: the head bowed, the shoulders a little forward, the sword hand low at his
  // side (its blade toward the stone), the other hand hanging; he settles into it over a second and stays still.
  Mourn(act, s) {
    const k = ease(clamp01(act.t / 1));
    return {
      spine: [5 + 4 * k, 0, 0], head: [18 + 12 * k, 0], breath: .8, breathDepth: .5,
      legs: { L: { foot: [s.width * .55, .04, .02], knee: [s.width * .6, s.hip, 1] }, R: { foot: [-s.width * .55, .04, -.04], knee: [-s.width * .6, s.hip, 1] } },
      arms: {
        R: { hand: [-s.width * .85, s.hip * .86, .16], elbow: [-s.width * 1.6, s.hip * 1.25, -.2], k: .9 * k },
        L: { hand: [s.width * .9, s.hip * .9, .02], elbow: [s.width * 1.5, s.hip * 1.25, -.15], k: .75 * k }
      }
    };
  },
  // A slow walk over the stance (the Keeper's walk to the fallen guardian's head): act.phase the cycle (radians, by the
  // ground walked), act.stride 0-1 how long the steps are as he speeds up and slows; the head a little down, the
  // sword hand low, the other arm swinging a little.
  Walk(act, s) {
    const a = .36 * act.stride, p = act.phase, lift = .11 * act.stride;
    const foot = (side, q) => [side * s.width * .55, .04 + lift * Math.max(0, Math.cos(q)), a * Math.sin(q)];
    return {
      hips: { at: [0, s.hip * (.975 + .012 * Math.cos(2 * p)), .02] }, spine: [5, 3 * Math.sin(p) * act.stride, 0], head: [18, 0],
      legs: { L: { foot: foot(1, p), knee: [s.width * .6, s.hip, 1] }, R: { foot: foot(-1, p + Math.PI), knee: [-s.width * .6, s.hip, 1] } },
      arms: {
        R: { hand: [-s.width * .85, s.hip * .88, .14 - .06 * Math.sin(p) * act.stride], elbow: [-s.width * 1.6, s.hip * 1.25, -.2], k: .9 },
        L: { hand: [s.width * .9, s.hip * .92, .04 + .16 * Math.sin(p + Math.PI) * act.stride], elbow: [s.width * 1.5, s.hip * 1.25, -.15], k: .75 }
      }
    };
  },
  // A step back, weight away, the hands half raised.
  StepBack(act, s) {
    const back = ease(clamp01(act.t / .5));
    return {
      spine: [-10 * back, 0, 0],
      hips: { at: [0, s.hip * (1 - .04 * back), -.22 * back] },
      legs: { R: { foot: [-s.width * .5, .02, -.32 * back], knee: [-s.width * .5, s.hip, 1] }, L: { foot: [s.width * .5, .02, -.06 * back], knee: [s.width * .5, s.hip, 1] } },
      arms: handsBefore(s, -.22 * back, .15 * back)
    };
  }
};

/** Both hands before his body, a little apart, at his belt (or raised by `up` metres), moved with his hips (`z`). */
function handsBefore(s, z = 0, up = 0) {
  return {
    L: { hand: [s.width * .5, s.hip * 1.02 + up, z + .28], elbow: [s.width * 1.5, s.hip * 1.0, z + .08] },
    R: { hand: [-s.width * .5, s.hip * 1.02 + up, z + .28], elbow: [-s.width * 1.5, s.hip * 1.0, z + .08] }
  };
}

/** The way the partner faces, level, in the world. */
function ahead(partner) {
  const across = partner.point('shoulderR').sub(partner.point('shoulderL')).setY(0).normalize();
  return new THREE.Vector3(0, 1, 0).cross(across).normalize();
}

/** A point beside the partner's chest middle, `x` metres to his left, in the world. */
function axis3(partner, x) {
  const l = partner.point('shoulderL'), r = partner.point('shoulderR');
  return l.sub(r).normalize().multiplyScalar(x);
}
