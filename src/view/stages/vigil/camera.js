// The eye of the vigil. On the bridge it stands low behind the Keeper and looks along the way to the temple, the storm
// and the moon over it: the first picture. On the square it rises and looks down over the crowd.
import * as THREE from 'three';
import { smoothstep } from '../../../geometry.js';
import { POWERS } from '../../../arsenal.js';
import { END, RISING, lyingBody } from '../../../colossus.js';
import { BRAZIERS, BRIDGE, COURT, DOOR, GUARDIAN, PILLARS, POSTS, SQUARE, STAIR, STATUES, ground as land } from '../../../levels/vigil/land.js';
import { LANTERN } from './bridge.js';
import { HAMMER, TAKINGS, shotAt } from '../../../levels/vigil/takings.js';

const scratch = new THREE.Vector3(), viewDir = new THREE.Vector3(), pillarDir = new THREE.Vector3();
const heroDir = new THREE.Vector3(), kingDir = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), vertical = new THREE.Vector3(0, 1, 0);
const kingTop = new THREE.Vector3();
const fit = (dir, forward, aspect) => {
  const depth = Math.max(.01, dir.dot(forward));
  return Math.max(Math.abs(dir.dot(up)) / depth, Math.abs(dir.dot(right)) / (depth * aspect));
};
const RAD = Math.PI / 180;
// The temple stands beyond the court's north edge: its face, wings and towers. The eye never goes inside it.
const inTemple = (x, y, z) => z < COURT.north - .3 && Math.abs(x) < 24 && y < COURT.y + 34;
// Is the point seen from the eye: no temple, no stair step or court rail before it.
function seen(eye, x, y, z) {
  for (let k = .05; k < 1; k += .025) if (inTemple(eye.x + (x - eye.x) * k, eye.y + (y - eye.y) * k, eye.z + (z - eye.z) * k)) return false;
  return !blockedByStone(eye, x, y, z);
}
const frame = { wide: 0, foe: null, aim: null };
const caughtPose = {}, guardianCaughtPose = {}, finishShotPose = {};
const swell = (a, b, c, d, t) => smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
const behind = new THREE.Vector3();
// A conservative sphere around the kneeling and bowing stone rig, including the mantle.
const finishBounds = new THREE.Sphere(new THREE.Vector3(GUARDIAN.x, GUARDIAN.y + 4.5, GUARDIAN.z), 8.2);
const fightFoe = run => run.enemies.find(e => e.type === (run.stepName === 'colossus' ? 'colossus' : 'shadow')) ?? null;
// The guardian down on one knee (state downed): the eye draws back and up over .8 s until the whole kneeling giant, his
// head and both planted fists, stands in the picture with the Keeper, holds there while he is down and comes back in over
// the second he rises in (RISING). Seconds in, the eye's distance behind the Keeper and its height in metres, the lens
// limits and margin, and how far round from his front toward the broken leg the resting eye comes (guardianCoverYaw).
// A quintic step: no jump in the eye's speed nor in its pull at either end.
const glide = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); };
const DOWN = { in: .8, back: 13, height: 4.2, lens: [50, 68], margin: 1.45, side: 42 * Math.PI / 180 };
// The kneeling giant in his own frame (side, height, front in metres, as the rules' bodyPoint): the crown over his bowed head
// (it comes down from 8 m in the crash), both planted fists and the far shoulder line, so the picture holds them all.
const KNEELING = [[0, 7.6, .6], [2.9, 1, 1.3], [-2.9, 1, 1.3], [2.4, 5.2, -.4], [-2.4, 5.2, -.4], [0, 3.6, -1.9]];
const BRIDGE_VIEW = { pitch: 3 * RAD, length: 8.2, lens: 46, portrait: { length: 8.6, lens: 64, pitch: -4 * RAD } };
const SQUARE_VIEW = { pitch: 24 * RAD, length: 8.4, lens: 50, portrait: { length: 14, lens: 70, pitch: 24 * RAD } };
// How far along the bridge the hero is: 1 on the bridge, 0 once on the square.
const onBridge = run => run.stepName === 'bridge' ? smoothstep(BRIDGE.foot - 2, BRIDGE.foot + 10, run.hero.z) : 0;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// The low sight line to the Keeper can pass through the moving stone or a statue on the rim.
function stoneBetween(at, hero, stone, radius, height) {
  const hx = hero.x - at.x, hz = hero.z - at.z, d = Math.hypot(hx, hz);
  if (d < .01) return false;
  const x = stone.x - at.x, z = stone.z - at.z, along = (x * hx + z * hz) / d;
  return along > 0 && along < d && Math.abs(x * hz - z * hx) / d < radius &&
    at.y + (hero.y + 1.15 - at.y) * along / d < (stone.y ?? 0) + height;
}

function cover(run, at, hero = run.hero) {
  const giant = run.enemies.find(e => e.type === 'colossus');
  if (giant && !['wake', 'dead'].includes(giant.state)) {
    const hx = hero.x - at.x, hz = hero.z - at.z, gx = giant.x - at.x, gz = giant.z - at.z;
    const angle = Math.abs(wrap(Math.atan2(gx, gz) - Math.atan2(hx, hz)));
    if (Math.hypot(gx, gz) < Math.hypot(hx, hz) && angle < 14 * RAD || stoneBetween(at, hero, giant, giant.radius, 9.3)) return true;
  }
  const ruin = giant?.state === 'dead' ? giant : !giant && run.story.guardian?.awake ? run.story.guardian : null;
  const arm = run.story.guardian?.arm;
  // The whole statue lies along his length (lyingBody): the stones along it, as high as he lies.
  const side = run.story.guardian?.collapse?.side, lying = ruin && side && run.story.guardian.keeperEnd ? lyingBody(ruin, side) : null;
  const lies = lying && [0, .25, .5, .75, 1].some(k => stoneBetween(at, hero,
    { x: lying.a.x + (lying.b.x - lying.a.x) * k, z: lying.a.z + (lying.b.z - lying.a.z) * k }, lying.r, 3.6));
  return !!(ruin && (lying ? lies : stoneBetween(at, hero, ruin, 3.6, 5.5)) || arm && stoneBetween(at, hero, arm, arm.r, 2.5) ||
    STATUES.some(g => stoneBetween(at, hero, g, 2.8 * g.size, 8.6 * g.size)));
}

function guardianCoverYaw(run, yaw) {
  const hero = run.hero, giant = run.enemies.find(e => e.type === 'colossus' && !['wake', 'dead', 'finish'].includes(e.state));
  if (!giant) {
    // Around the fallen guardian, keep the current heading if possible, otherwise find the nearer clear side.
    for (let i = 1; i <= 12; i++) for (const sign of [-1, 1]) {
      const a = yaw + sign * i * 15 * RAD;
      scratch.set(hero.x - Math.sin(a) * 9, hero.y + 4, hero.z - Math.cos(a) * 9);
      if (!cover(run, scratch)) return a;
    }
    return yaw;
  }
  const angle = Math.atan2(giant.x - hero.x, giant.z - hero.z);
  // Down on his knee, the resting eye comes round before him on the side of the leg he broke (DOWN.side from his front):
  // from there his bowed head shows its burning eyes, the broken shin lies toward the picture and the Keeper stands
  // between. Only while that side is clear; the hand's turn wins as ever (src/camera.js keeps this for a resting hand).
  // Reduced motion: no swing round him, the eye only stands back.
  const limp = run.story.guardian?.limpLeg;
  if (giant.state === 'downed' && limp && !frame.calm) {
    const side = limp === 'l' ? 1 : -1, c = Math.cos(DOWN.side), s = Math.sin(DOWN.side) * side;
    const dx = giant.fx * c + giant.fz * s, dz = giant.fz * c - giant.fx * s;
    const a = Math.atan2((hero.x + giant.x) / 2 - giant.x - dx * 15, (hero.z + giant.z) / 2 - giant.z - dz * 15);
    scratch.set(hero.x - Math.sin(a) * DOWN.back, hero.y + DOWN.height, hero.z - Math.cos(a) * DOWN.back);
    if (!cover(run, scratch)) return a;
  }
  // Keep the nearest good shoulder of the Keeper. A window of yaw avoids chasing every step.
  const delta = wrap(yaw - angle), preferred = angle + Math.max(-.60, Math.min(.60, delta));
  for (const a of [preferred, angle, angle - .8, angle + .8, angle - 1.15, angle + 1.15].sort((a, b) => Math.abs(wrap(a - yaw)) - Math.abs(wrap(b - yaw)))) {
    scratch.set(hero.x - Math.sin(a) * 9, hero.y + 3.5, hero.z - Math.cos(a) * 9);
    if (!cover(run, scratch)) return a;
  }
  return preferred;
}

function guardianAim(at, hero, foe, half, aspect, shot = false) {
  heroDir.set(hero.x, hero.y + 1.1, hero.z).sub(at).normalize();
  const azimuth = Math.atan2(heroDir.x, heroDir.z);
  const elevation = Math.atan2(heroDir.y, Math.hypot(heroDir.x, heroDir.z));
  const giantAngle = Math.atan2(foe.x - at.x, foe.z - at.z), limit = shot ? Math.atan(half * aspect * .40) : 0;
  const side = Math.max(-limit, Math.min(limit, wrap(giantAngle - azimuth)));
  const tilt = elevation + Math.atan(half * .46);
  viewDir.set(Math.sin(azimuth + side) * Math.cos(tilt), Math.sin(tilt), Math.cos(azimuth + side) * Math.cos(tilt));
}

// The picture of the kneeling giant: the middle of the angles of his crown, fists and shoulders and of the Keeper whole
// (on a tall screen a little room under his feet, over the thumbs), with a lens that holds them all with a margin. Blended
// into the duel's own aim (viewDir) by `down`.
function downLook(at, hero, foe, lens, portrait, aspect, down) {
  const base = Math.atan2(viewDir.x, viewDir.z), baseUp = Math.asin(Math.max(-1, Math.min(1, viewDir.y)));
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
  const take = (x, y, z) => {
    const a = wrap(Math.atan2(x - at.x, z - at.z) - base), v = Math.atan2(y - at.y, Math.hypot(x - at.x, z - at.z));
    left = Math.min(left, a); right = Math.max(right, a); low = Math.min(low, v); high = Math.max(high, v);
  };
  const floor = land.height(foe.x, foe.z);
  for (const [side, y, front] of KNEELING) take(foe.x + foe.fz * side + foe.fx * front, floor + y, foe.z - foe.fx * side + foe.fz * front);
  take(hero.x, hero.y + 2.1, hero.z);
  take(hero.x, hero.y - (portrait ? 1.1 : .2), hero.z);
  const across = 2 * Math.atan(Math.tan((right - left) / 2) / aspect);
  const want = Math.max(DOWN.lens[0], Math.min(portrait ? 84 : DOWN.lens[1], Math.max(high - low, across) / RAD * DOWN.margin));
  const yaw = base + (left + right) / 2 * down, pitch = baseUp + ((low + high) / 2 - baseUp) * down;
  viewDir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  return lens + (want - lens) * down;
}

// It starts as on the bridge, where the prologue begins: the rig reads these before it first asks frame().
export const camera = {
  ...BRIDGE_VIEW, portrait: { ...BRIDGE_VIEW.portrait },
  // The Keeper's full run: the lens opens 5 degrees and the eye stands .8 m further back.
  sprint: { lens: 5, back: .8 },
  // The eye never turns by itself here; the hand's view holds until 4 s of plain running (src/camera.js).
  still: { hold: 4 },
  cover,
  coverYaw: guardianCoverYaw,
  coverActive: run => run.stepName === 'colossus' || run.stepName === 'king' && Math.hypot(run.hero.x, run.hero.z) < 20,
  // The duels' foe the eye keeps in the picture while the hand rests (src/camera.js): the guardian, the King.
  // Not while a fire is lost and the picture turns to its dying pillar (3.5 s from the loss).
  keep: run => {
    const foe = fightFoe(run);
    if (run.stepName === 'colossus') return foe && !['finish', 'dead'].includes(foe.state) ? foe : null;
    return run.stepName === 'king' && !(run.tick - (run.story.lossAt ?? -1e9) < 210) && foe?.state !== 'wake' ? foe : null;
  },
  // He fights when a foe stands within 14 m and is up.
  fighting: run => run.enemies.some(e => e.type === 'colossus' && e.state !== 'dead' || e.hp > 0 && !['dead', 'dying'].includes(e.state) && Math.hypot(e.x - run.hero.x, e.z - run.hero.z) < 14),
  frame(run, calm = false) {
    // From the bridge's view to the square's in about 1.5 s of play, whatever his pace: it never turns the eye.
    const want = onBridge(run), dt = Math.max(0, Math.min(.1, (run.tick - (frame.at ?? run.tick)) / 60));
    frame.at = run.tick;
    frame.k = frame.k === undefined || dt === 0 && Math.abs(frame.k - want) > .5 ? want : frame.k + (want - frame.k) * (1 - Math.exp(-dt * 3));
    const k = frame.k;
    this.pitch = SQUARE_VIEW.pitch + (BRIDGE_VIEW.pitch - SQUARE_VIEW.pitch) * k;
    this.length = SQUARE_VIEW.length + (BRIDGE_VIEW.length - SQUARE_VIEW.length) * k;
    this.lens = SQUARE_VIEW.lens + (BRIDGE_VIEW.lens - SQUARE_VIEW.lens) * k;
    this.portrait.length = SQUARE_VIEW.portrait.length + (BRIDGE_VIEW.portrait.length - SQUARE_VIEW.portrait.length) * k;
    this.portrait.lens = SQUARE_VIEW.portrait.lens + (BRIDGE_VIEW.portrait.lens - SQUARE_VIEW.portrait.lens) * k;
    this.portrait.pitch = SQUARE_VIEW.portrait.pitch + (BRIDGE_VIEW.portrait.pitch - SQUARE_VIEW.portrait.pitch) * k;
    // Over the crowd the eye stands back and looks down a little, so the whole ring round the hero shows.
    frame.wide = run.stepName === 'horde' ? 1 : 0;
    const type = run.stepName === 'colossus' ? 'colossus' : run.stepName === 'king' ? 'shadow' : null;
    frame.foe = type ? fightFoe(run) : null;
    frame.aimRate = type === 'colossus' ? 8 : 3.5;
    frame.aimOnly = !!frame.foe;
    const hero = run.hero, foe = frame.foe;
    frame.aim = foe ? Math.atan2(foe.x - hero.x, foe.z - hero.z)
      : hero.z < COURT.north + 3 ? Math.PI : null;
    frame.pan = frame.lossView = frame.down = 0;
    frame.calm = calm;
    if (type === 'shadow' && foe) {
      this.lens = 66;
      this.portrait.lens = 102;
      this.portrait.length = 12;
      const dying = run.story.powers ? POWERS.findLastIndex(name => !run.story.powers[name]) : -1;
      const age = run.tick - (run.story.lossAt ?? -1000) - (TAKINGS[POWERS[dying]] ? TAKINGS[POWERS[dying]].out : 0);
      // Reduced motion: no turn toward the pillar that goes out, no zoom; the caption and the pillar itself tell it. Nor
      // for a Keeper who stays off the King's arena: his fires go from afar while he can walk, and a turn of the picture
      // alone would set it against the controls.
            const showing = !calm && !!run.story.arena && dying >= 0 && age >= 0 && age < 120;
      if (showing) frame.lossView = smoothstep(0, 25, age) * (1 - smoothstep(87, 120, age));
      if (showing) {
        frame.pan = frame.lossView;
        frame.beacon = PILLARS[dying];
        frame.beaconLife = run.story.pillars[dying];
      }
    }
    return frame;
  },
  // How far behind the Keeper the King's duel eye stands (follow below): the rig's settle measures its room with it.
  reach: (run, portrait) => fightFoe(run)?.type === 'shadow' ? (portrait ? 9 : 6.3) : null,
  follow(run, yaw, at, to, portrait, lens, hero, blend, aspect, dt) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (blend.king > .001) {
      // Out past a court rail the eye goes only a little way over the air, at its own height, not so far that the
      // mountain's flank fills the foreground.
      let back = portrait ? 9 : 6.3;
      if (hero.z <= COURT.south) for (let k = .3; k < back; k += .3) {
        const px = hero.x - fx * k, pz = hero.z - fz * k;
        if (pz < COURT.north) break;                       // the temple: the rig's clip keeps the eye off it
        if (land.walk(px, pz) > 0) { back = Math.min(back, k + OUT_PAST_RAIL); break; }
      }
      scratch.set(hero.x - fx * back, hero.y + 2.5, hero.z - fz * back);
      at.lerp(scratch, blend.king);
      scratch.set(hero.x + fx * 5, hero.y + 2.4, hero.z + fz * 5);
      to.lerp(scratch, blend.king);
      lens += ((portrait ? 104 : 72) - lens) * blend.king;
    }
    if (blend.guardian > .001) {
      const foe = frame.foe ?? GUARDIAN;
      const gap = Math.hypot(foe.x - hero.x, foe.z - hero.z);
      // A low, close eye gives the guardian its scale. Retreat only for a distant foe.
      const pull = smoothstep(7, 16, gap);
      blend.guardianPull ??= pull;
      const change = Math.max(-1, Math.min(1, (pull - blend.guardianPull) * 3));
      blend.guardianPull = Math.max(0, Math.min(1, blend.guardianPull + change * dt * .45));
      // Down on his knee: the eye goes back and up by a quintic step of his state's time (no jump in its speed), so it is
      // the same in play and in the lab's stepped clock; between two ticks it runs on with the picture's own time. Reduced
      // motion: half the way and slower in. Only its distance and height change: the yaw stays the hand's and the keep rules'.
      if (blend.downTick !== run.tick) { blend.downTick = run.tick; blend.downSub = 0; }
      else blend.downSub = Math.min(1, blend.downSub + dt * 60);
      const t = (foe.stateTick ?? 0) + blend.downSub;
      const down = frame.down = (foe.state === 'downed' ? glide(0, DOWN.in * 60 * (frame.calm ? 1.6 : 1), t)
        : foe.state === 'rising' ? 1 - glide(0, RISING, t) : 0) * (frame.calm ? .5 : 1);
      const back = THREE.MathUtils.lerp(8.4 + 5.6 * blend.guardianPull, Math.max(DOWN.back, 8.4 + 5.6 * blend.guardianPull), down);
      const height = THREE.MathUtils.lerp(3.25 + 2.75 * blend.guardianPull, Math.max(DOWN.height, 3.25 + 2.75 * blend.guardianPull), down);
      scratch.set(hero.x - fx * back, hero.y + height, hero.z - fz * back);
      at.lerp(scratch, blend.guardian);
      const lead = Math.min(portrait ? 3 : 6, gap * .35);
      // On a narrow screen, leave the story hint above the guardian while keeping the Keeper over the thumbs.
      const hintRoom = smoothstep(5, 12, gap) * (1 - smoothstep(12, 17, gap));
      scratch.set(hero.x + fx * lead, hero.y + (portrait ? 2.3 + 1.65 * hintRoom : 1.9), hero.z + fz * lead);
      to.lerp(scratch, blend.guardian);
      lens += ((portrait ? 68 : 57) - lens) * blend.guardian;
    }
    return lens;
  },
  look(run, at, to, portrait, lens, aspect) {
    if (run.stepName === 'colossus' && frame.foe) {
      lens = portrait ? 80 : 68;
    }
    if (frame.pan > 0) {
      // Aim at the falling head of the light with a picture-only tilt (no roll: the picture's up stays the world's).
      // Keep the walking yaw and the position of the eye unchanged, including while a blow has been reserved. Only
      // where it shows something: checked every tick, the turn happens while from the eye the pillar's head is really
      // seen (no stone of the temple, the stair or the court before it), the Keeper, the King and the head all fit the
      // play's own lens (it never widens) and the King stands whole in the frame or more than 6 m off. Else no turn:
      // the row of fires tells the loss.
      const beacon = frame.beacon, king = frame.foe;
      viewDir.copy(to).sub(at);
      const distance = viewDir.length();
      viewDir.normalize();
      const headY = beacon.y + 2.6 + 460 * frame.beaconLife ** 1.5;
      pillarDir.set(beacon.x, headY, beacon.z).sub(at).normalize();
      heroDir.set(run.hero.x, run.hero.y + 1, run.hero.z).sub(at).normalize();
      kingDir.set(king.x, land.height(king.x, king.z) + 2.7, king.z).sub(at).normalize();
      scratch.copy(heroDir).add(kingDir).normalize().add(pillarDir).normalize();
      right.crossVectors(scratch, vertical).normalize();
      up.crossVectors(right, scratch).normalize();
      const half = Math.tan(lens * RAD / 2), floor = land.height(king.x, king.z);
      const whole = [.2, 5.4].every(h => fit(kingTop.set(king.x, floor + h, king.z).sub(at).normalize(), scratch, aspect) <= half);
      const far = Math.hypot(king.x - run.hero.x, king.z - run.hero.z) > 6;
      frame.turnOk = seen(at, beacon.x, headY, beacon.z) && Math.max(fit(heroDir, scratch, aspect), fit(kingDir, scratch, aspect), fit(pillarDir, scratch, aspect)) * 1.08 <= half
        && (whole || far);
      // Checked every tick: a turn that stops fitting (the head falls out, he steps away) eases back off, never jumps.
      if (frame.turnFor !== run.story.lossAt) { frame.turnFor = run.story.lossAt; frame.turn = 0; }
      frame.turn += ((frame.turnOk ? 1 : 0) - frame.turn) * .12;
      viewDir.lerp(scratch, frame.pan * frame.turn).normalize();
      to.copy(at).addScaledVector(viewDir, distance);
    }
    return lens;
  },
  finishLook(run, at, to, portrait, lens, aspect, shot) {
    if (run.stepName !== 'colossus' || !frame.foe) return lens;
    lens = Math.min(portrait ? 84 : 68, lens);
    const hero = run.hero, foe = frame.foe;
    // The end's own shots are composed: from the low eye on, nothing re-aims them.
    if (foe.state === 'finish' && shot > .001 && run.story.guardian.collapse && foe.stateTick >= END.slowUntil + 6) return lens;
    const pose = foe.state === 'finish' ? finishPose(run, hero, 0, finishShotPose) : null;
    const h = pose ?? hero;
    heroDir.set(h.x, h.y + 1.1, h.z).sub(at).normalize();
    viewDir.copy(to).sub(at).normalize();
    right.crossVectors(viewDir, vertical).normalize();
    up.crossVectors(right, viewDir).normalize();
    const half = Math.tan(lens * RAD / 2);
    if (shot > .001 && fit(heroDir, viewDir, aspect) < half * .78 && heroDir.dot(viewDir) > 0) return lens;
    // Keep the Keeper's chest in the lower third, leaving the upper area for the giant. During play the eye
    // stays on the walking direction; a short story shot may also pan within the Keeper's framing margin.
    guardianAim(at, h, foe, half, aspect, shot > .001);
    if (frame.down > .001 && !(shot > .001)) lens = downLook(at, h, foe, lens, portrait, aspect, frame.down);
    to.copy(at).addScaledVector(viewDir, 10);
    return lens;
  },
  followTarget(run, hero, blend) {
    blend.guardian = run.stepName === 'colossus' ? 1 : 0;
    blend.king = run.stepName === 'king' && frame.foe ? (1 - smoothstep(12, 22, Math.hypot(frame.foe.x - hero.x, frame.foe.z - hero.z))) * (1 - smoothstep(COURT.south + 2, COURT.south + 8, hero.z)) : 0;
  },
  // The eye stays inside the balustrade: beyond it there is only the drop to the clouds.
  // The bowls and door posts of the court are walls to it too, so it climbs and swings away from them as from a rail.
  // In the King's duel on the court the eye may go out past the east, west and south rails, over the air: from its
  // height it sees over a rail, and only the temple's face, the door posts and the bowls stop it there.
  // On the square as on the court the eye goes out over the parapet: there is only air there. A guardian on its plinth
  // between the eye and the Keeper steps out of the picture (index.js between()).
  room(x, z, dx, dz, far, run) {
    const margin = inCourtFurniture(x, COURT.y, z, .3) ? 0 : .3, court = run?.stepName === 'king' && z <= COURT.south;
    // A Keeper standing against a door post: that post does not close every way round him (the eye had climbed over him).
    const own = POSTS.find(p => Math.hypot(x - p.x, z - p.z) < p.r) ?? null;
    // So does the bridge: over its parapets there is only air, the guardians on their pairs stand far out.
    const square = !!run && (Math.hypot(x - SQUARE.x, z - SQUARE.z) < SQUARE.r - .2 || Math.abs(x) <= BRIDGE.half + .2 && z > BRIDGE.foot - 1);
    for (let s = .3; s < far; s += .3) {
      const px = x + dx * s, pz = z + dz * s;
      if (inCourtFurniture(px, COURT.y, pz, margin, own)) return s;
      if (court ? pz < COURT.north : square ? false : land.walk(px, pz) > 0) return s;
    }
    return far;
  },
  clip(pivot, direction, length) {
    // A pivot already beside a bowl (the Keeper stands against it) keeps only the bowl and its flame out, without the
    // margin round them: with the margin the eye would come into his head.
    const margin = inCourtFurniture(pivot.x, pivot.y, pivot.z, .3) ? 0 : .3, own = POSTS.find(p => Math.hypot(pivot.x - p.x, pivot.z - p.z) < p.r) ?? null;
    for (let s = .15; s < length + .15; s += .15) {
      const at = Math.min(s, length), px = pivot.x + direction.x * at, pz = pivot.z + direction.z * at, py = pivot.y + direction.y * at;
      // Against the temple the eye stops short of the stone, however close that is: frame() turns it away from there.
      if (inTemple(px, py, pz)) return Math.max(.3, at - .45);
      // Nor inside a brazier on the court or a post of the door.
      if (inCourtFurniture(px, py, pz, margin, own)) return Math.min(length, Math.max(1.2, at - .45));
      // The bridge's parapet and its lanterns stand in the open air the eye may cross: it goes over them, never into them.
      if (inParapet(px, py, pz)) return Math.min(length, Math.max(1.2, at - .45));
      // The stone's height counts only where there is stone (and its parapet): out over the air there is no floor.
      if (land.walk(px, pz) < .8 && py < land.height(px, pz) + .4) return Math.max(2.4, at - .45);
    }
    return length;
  }
};

export { finishPose } from './scene.js';

/** Inside the bridge's parapet wall (1.2 m) or one of its lanterns (1.9 m), with a little room round them. */
function inParapet(x, y, z) {
  if (z < BRIDGE.foot - .5 || Math.abs(Math.abs(x) - LANTERN.x) > .6) return false;
  const lantern = Math.abs(z - (LANTERN.first + Math.round((z - LANTERN.first) / LANTERN.every) * LANTERN.every)) < .7;
  return y < land.height(x, z) + (lantern ? 1.9 : 1.2);
}
import { closeCatch, fallenHead, finishPose, HEAD_EYE, HEAD_TWO, headRest, setHammerOffset, setCatchRig } from './scene.js';

const OUT_PAST_RAIL = 2.4;   // metres the eye may go out past a court rail in the King's duel
function inCourtFurniture(x, y, z, margin, skip = null) {
  if (y > COURT.y + DOOR.tall || z > COURT.south + 1) return false;
  for (const b of BRAZIERS) if (y < COURT.y + 6 && Math.hypot(x - b.x, z - b.z) < b.r + margin) return true;   // the bowl and its flame
  for (const p of POSTS) if (p !== skip && Math.hypot(x - p.x, z - p.z) < p.r) return true;
  return false;
}

export function heroPose(run, hero, mix = 0, rig) {
  setHammerOffset(run, rig?.hammerImpactOffset);
  const finishing = finishPose(run, hero, mix);
  if (finishing) return finishing;
  const caught = run.enemies.find(e => e.type === 'colossus' && e.state === 'caught');
  if (caught) {
    setCatchRig(run, rig);
    const t = caught.stateTick + mix;
    const yaw = Math.atan2(caught.x - hero.x, caught.z - hero.z);
    const recoil = .25 * smoothstep(76, 86, t) * (1 - smoothstep(99, 116, t));
    Object.assign(guardianCaughtPose, {
      x: hero.x - Math.sin(yaw) * recoil, z: hero.z - Math.cos(yaw) * recoil, y: hero.y,
      yaw, clip: 'GetUp',
      moment: t < 112 ? .90 - .25 * smoothstep(0, 32, t) : .65 + .35 * smoothstep(112, 145, t),
      brace: smoothstep(10, 30, t) * (1 - smoothstep(107, 125, t)),
      weapon: 'spear'
    });
    return guardianCaughtPose;
  }
  const king = run.enemies.find(e => e.type === 'shadow' && e.state === 'catch');
  if (!king || run.stepName !== 'king') return null;
  const dx = king.x - hero.x, dz = king.z - hero.z, d = Math.hypot(dx, dz) || 1;
  const t = king.stateTick + mix, H = HAMMER, long = run.tuning.king.catch;
  if (run.story.taking === 'spear') return spearPose(run, hero, king, t, long, dx / d, dz / d);
  if (run.story.taking === 'dawn') return dawnPose(run, hero, king, t, long, dx / d, dz / d);
  if (run.story.taking === 'fire') return flamePose(run, hero, king, t, run.tuning.king.catch, dx / d, dz / d);
  // Near until the cut (then the rules have put him in the far staging); from afar from the start.
  const near = closeCatch(run, king) && t < H.squeeze;
  // The hammer's film (takings.js), the Keeper's half: near, he swings it down from above and hangs on it in the claw;
  // from afar (and after the cut) he has hurled it and stands braced, his hand still raised; at the burst he flinches,
  // then sets himself (shock, then resolve), and steps back to his stance.
  const recoil = .5 * swell(H.burst, H.burst + 10, H.back, long, t);
  caughtPose.x = hero.x - dx / d * recoil;
  caughtPose.z = hero.z - dz / d * recoil;
  caughtPose.y = near ? hero.y + .55 * smoothstep(0, 16, t) : undefined;
  caughtPose.yaw = Math.atan2(dx, dz);
  caughtPose.clip = 'Smash';
  caughtPose.moment = near ? .08 + .14 * smoothstep(2, H.caught, t)
    : t < H.burst ? .10 + .14 * smoothstep(0, 12, t) : .24 + .06 * smoothstep(H.burst, H.burst + 8, t) + .5 * smoothstep(H.back, long, t);
  // His half second (keeper .. again): up from the recoil, the empty hand still closed round a handle that is gone,
  // held before his chest: the Dawn's gathering pose, early, its light not lit.
  if (t >= H.keeper && t < H.again) { caughtPose.clip = 'Dawn'; caughtPose.moment = .07 + .03 * smoothstep(H.keeper, H.again, t); caughtPose.weapon = null; }
  caughtPose.weapon = near || t < H.release ? 'hammer' : null;
  caughtPose.weaponScale = 1;
  caughtPose.weaponCooling = near ? smoothstep(H.caught, H.squeeze, t) * .5 : 0;
  return caughtPose;
}

/**
 * The spear's film, the Keeper's half: he hurls the spear (the lunge's thrust, early), stands braced after it; his half
 * second at the snap (empty hands before his chest); he steps back to his stance.
 */
function spearPose(run, hero, king, t, long, fx, fz) {
  const S = TAKINGS.spear, recoil = .5 * swell(S.snap, S.snap + 10, S.back, long, t);
  caughtPose.x = hero.x - fx * recoil;
  caughtPose.z = hero.z - fz * recoil;
  caughtPose.y = undefined;
  caughtPose.yaw = Math.atan2(fx, fz);
  caughtPose.clip = 'Lunge';
  caughtPose.moment = t < S.stick ? .18 + .3 * smoothstep(0, S.release, t) : .48 + .5 * smoothstep(S.back, long, t);
  if (t >= S.keeper && t < S.again) { caughtPose.clip = 'Dawn'; caughtPose.moment = .07 + .03 * smoothstep(S.keeper, S.again, t); }
  caughtPose.weapon = t < S.release ? 'spear' : null;
  caughtPose.weaponScale = 1;
  caughtPose.weaponCooling = 0;
  return caughtPose;
}

/**
 * The Dawn's film, the Keeper's half: he casts it, his hand high and open toward the King (the Dawn's own pose) and
 * holds it there while it seems to work; as the King's ribs drink it his hand empties and falls; on his half second he
 * goes down on one knee (the farewell's kneel), and stays down until he gets up to his stance at the end.
 */
function dawnPose(run, hero, king, t, long, fx, fz) {
  const D = TAKINGS.dawn;
  caughtPose.x = hero.x; caughtPose.z = hero.z; caughtPose.y = undefined;
  caughtPose.yaw = Math.atan2(fx, fz);
  if (t < D.keeper) {
    caughtPose.clip = 'Dawn';
    // His arm held out through the pour, against the pull; it empties and falls only at the shut.
    const held = .3;      // the Dawn clip's arm reaching out at him
    caughtPose.moment = .08 + (held - .08) * smoothstep(0, D.fly, t) + .2 * smoothstep(D.shut - 6, D.shut + 10, t);
  } else {
    caughtPose.clip = 'GetUp';
    caughtPose.moment = .46 + .02 * smoothstep(D.keeper, D.again, t) + .5 * smoothstep(D.back, long, t);
  }
  caughtPose.weapon = null;
  caughtPose.weaponScale = 1;
  caughtPose.weaponCooling = 0;
  return caughtPose;
}

/**
 * The flame's film, the Keeper's half: one burning stroke with everything in it, held where the King's claw catches
 * the blade; at the snap he is thrown back with the broken blade; on his half second he holds it before him and looks
 * at the stump, where one ember still breathes.
 */
function flamePose(run, hero, king, t, long, fx, fz) {
  const F = TAKINGS.fire, thrown = .8 * smoothstep(F.snap, F.snap + 10, t);
  caughtPose.x = hero.x - fx * thrown; caughtPose.z = hero.z - fz * thrown; caughtPose.y = undefined;
  caughtPose.yaw = Math.atan2(fx, fz);
  // The stroke comes down from above (the hammer's overhead swing, sword in hand), the blade held out high at the King's
  // chest, where his claw takes it; after the snap he is thrown back; then he holds the stump up before his face.
  if (t < F.keeper) {
    caughtPose.clip = 'Smash';
    caughtPose.moment = t < F.snap ? .06 + .1 * smoothstep(0, F.catch, t) : .16 + .3 * smoothstep(F.snap, F.snap + 16, t);
  } else {
    caughtPose.clip = 'Dawn';
    caughtPose.moment = .07 + .02 * smoothstep(F.keeper, F.again, t);
  }
  caughtPose.weapon = 'sword';
  caughtPose.weaponScale = 1;
  caughtPose.weaponCooling = 0;
  return caughtPose;
}

/** A film's shot where the stone and the court's bowls and posts let it stand (true); else the shot before it stays. */
function framed(shot, eye, aim, lens) {
  let free = !blockedByStone(eye, aim.x, aim.y, aim.z) && eye.y > land.height(eye.x, eye.z) + .5 && land.walk(eye.x, eye.z) < .5;
  for (let s = 0; free && s <= 1; s += .1) free = !inCourtFurniture(eye.x + (aim.x - eye.x) * s, eye.y + (aim.y - eye.y) * s, eye.z + (aim.z - eye.z) * s, s ? 0 : .3);
  if (free) { shot.at.copy(eye); shot.to.copy(aim); shot.lens = lens; }
  return free;
}

const cuts = new WeakMap();
function allowCut(run, key, want) {
  let last = cuts.get(run);
  if (last && run.tick < last.tick) last = null;
  if (!want) return 0;
  if (last?.key === key) return want;
  if (last && run.tick - last.tick < 900 && !['entrance', 'catch', 'last', 'finish'].includes(key)) return 0;
  cuts.set(run, { key, tick: run.tick });
  return want;
}

// Angular clearance of the hammer from the court fires, including the bowls' width.
function fireClearance(x, z, hx, hz) {
  const dx = hx - x, dz = hz - z, distance = Math.hypot(dx, dz);
  let clearance = Infinity;
  for (const b of BRAZIERS) {
    const bx = b.x - x, bz = b.z - z, depth = bx * dx + bz * dz;
    if (depth <= 0) continue;
    const gap = Math.abs(bx * dz - bz * dx) / distance;
    clearance = Math.min(clearance, (gap - b.r) / Math.hypot(bx, bz));
  }
  return clearance;
}

// The court mesh is baked by tools/vigil.py. Match its forty stepped walls, every fourth
// stair lantern, and the court parapet, including the wider caps. Give the rays a little room.
const catchRails = [], catchSteps = [];
function stoneBox(x, y, z, w, h, d) {
  return new THREE.Box3(new THREE.Vector3(x - w / 2, y, z - d / 2), new THREE.Vector3(x + w / 2, y + h, z + d / 2));
}
function railBox(x, y, z, w, h, d) {
  catchRails.push(stoneBox(x, y, z, w, h, d).expandByScalar(.08));
}
{
  const steps = 40, tread = (STAIR.from - STAIR.to) / steps;
  for (let i = 0; i < steps; i++) {
    const z = STAIR.from - (i + .5) * tread, top = (i + .5) * STAIR.rise / steps;
    catchSteps.push(stoneBox(0, -2, z, STAIR.half * 2, top + 2, tread + .03));
  }
  catchSteps.push(stoneBox(0, COURT.y - 8.1, (COURT.north + COURT.south) / 2,
    COURT.half * 2 + 1.4, 8.1, COURT.south - COURT.north + 1));
  for (const side of [-1, 1]) {
    for (let i = 0; i < steps; i++) {
      const x = side * (STAIR.half + .35), z = STAIR.from - (i + .5) * tread, top = (i + .5) * STAIR.rise / steps;
      railBox(x, -2, z, .7, top + 2.9, tread + .02);
      if (i % 4 === 0) railBox(x, top + .9, z, .92, 1.3, .92);
    }
    for (let i = 0; i < COURT.south - COURT.north; i++) {
      const lamp = i === 0 || i === COURT.south - COURT.north - 1;
      railBox(side * (COURT.half + .45), COURT.y, COURT.south - i - .5,
        lamp ? .92 : .74, lamp ? 1.3 : .94, lamp ? .92 : 1.04);
    }
    for (let i = 0; i < Math.floor(COURT.half - STAIR.half - .5); i++) {
      railBox(side * (STAIR.half + 1.2 + i), COURT.y, COURT.south + .45, 1.04, .94, .74);
    }
  }
}

const catchEye = new THREE.Vector3(), catchPoint = new THREE.Vector3(), catchRay = new THREE.Ray();
const closeEye = new THREE.Vector3(), closeAim = new THREE.Vector3();
function blockedByStone(eye, x, y, z) {
  catchPoint.set(x, y, z).sub(eye);
  const distance = catchPoint.length();
  catchRay.set(eye, catchPoint.divideScalar(distance));
  return catchRails.some(box => catchRay.intersectBox(box, catchPoint) && catchPoint.distanceToSquared(eye) < distance ** 2) ||
    // The rules use a slope here, the mesh uses steps: the last fraction of a metre can touch the boot.
    catchSteps.some(box => catchRay.intersectBox(box, catchPoint) && catchPoint.distanceToSquared(eye) < (distance - .45) ** 2);
}

function chooseCatchEye(shot, hero, fx, fz, mx, mz, height, back, side, along, hx, hz) {
  let best = Infinity;
  for (const s of [side, -side]) for (const lift of [0, 2, 4, 6]) for (const scale of [1, .8, 1.2]) for (const a of [along, 1, 5]) {
    catchEye.set(mx + fx * a - fz * s * back * scale, height + lift,
      Math.max(COURT.north + .8, mz + fz * a + fx * s * back * scale));
    if (catchEye.y < land.height(catchEye.x, catchEye.z) + .4) continue;
    const fire = Math.max(0, .12 - fireClearance(catchEye.x, catchEye.z, hx, hz));
    const cost = fire * 10 + lift * .4 + Math.abs(scale - 1) * 3 + Math.abs(a - along) * .15 + (s === side ? 0 : .25);
    if (cost >= best) continue;
    let blocked = 0;
    // The Keeper recoils .52 m during the pose. Check both ends of that movement so the eye
    // stays on one side through the catch, even when his feet are very close to a step or rail.
    for (const recoil of [0, .52]) {
      const x = hero.x + fx * recoil, z = hero.z + fz * recoil;
      for (const foot of [-.25, .25]) {
        if (blockedByStone(catchEye, x - fz * foot, hero.y + .12, z + fx * foot)) blocked++;
      }
      for (const h of [1.05, 1.95]) {
        if (blockedByStone(catchEye, x, hero.y + h, z)) blocked++;
      }
    }
    const score = blocked * 100 + cost;
    if (score < best) { best = score; shot.at.copy(catchEye); }
    if (best === 0) return;
  }
}

const lowEyes = new WeakMap(), lowShot = { at: new THREE.Vector3(), to: new THREE.Vector3(), lens: 50 };
const GIANT_TOP = 6.5;
// The low eye frames by measure: the giant's head and chest (from his chest to a band of sky over his crown, as wide as
// his shoulders) and the Keeper whole on his landing, each seen at its angle from the eye. The middle of those angles is
// where it looks; the lens holds them all with a margin.
function fitLow(eye, foe, landing, aspect) {
  const floor = land.height(foe.x, foe.z), y = floor + 1.7;
  let ux = landing.x - foe.x, uz = landing.z - foe.z;
  const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
  // Kneeling, his head and chest lean over his knees toward the Keeper.
  const cx = foe.x + ux * 1.2, cz = foe.z + uz * 1.2, ref = Math.atan2(cx - eye.x, cz - eye.z);
  const sx = Math.cos(ref), sz = -Math.sin(ref);
  const points = [];
  for (const s of [-1.5, 1.5]) for (const h of [2.4, GIANT_TOP + 1.1]) points.push([cx + sx * s, floor + h, cz + sz * s]);
  for (const s of [-.55, .55]) for (const h of [-.05, 2]) points.push([landing.x + sx * s, floor + h, landing.z + sz * s]);
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
  for (const [x, py, z] of points) {
    const a = wrap(Math.atan2(x - eye.x, z - eye.z) - ref), v = Math.atan2(py - y, Math.hypot(x - eye.x, z - eye.z));
    left = Math.min(left, a); right = Math.max(right, a); low = Math.min(low, v); high = Math.max(high, v);
  }
  const across = 2 * Math.atan(Math.tan((right - left) / 2) / aspect);
  return { yaw: ref + (left + right) / 2, pitch: (low + high) / 2, lens: Math.max(high - low, across) / RAD * 1.1 };
}
// The end's low eye: 1.7 m over the stone, behind the Keeper's landing, in front of the giant's face and a little aside,
// framing his kneeling head and chest whole with the Keeper on the ground before him. Where the square's rim is near
// behind the Keeper it comes nearer with a wider lens rather than round to his side. Chosen once per end and screen shape.
function lowEye(run, foe, landing, portrait, aspect) {
  const scene = run.story.guardian.collapse;
  if (!lowEyes.has(scene)) lowEyes.set(scene, []);
  const kept = lowEyes.get(scene), shape = portrait ? 1 : 0;
  let eye = kept[shape];
  if (!eye) {
    const ux0 = landing.x - foe.x, uz0 = landing.z - foe.z, d = Math.hypot(ux0, uz0) || 1, ux = ux0 / d, uz = uz0 / d;
    const widest = portrait ? 86 : 70;
    let best = Infinity;
    for (const reach of [7.2, 7.8, 8.4, 9, 9.6, 10.4, 11.2, 12]) for (const angle of [.12, -.12, .25, -.25, .4, -.4, .55, -.55, .75, -.75, 1, -1, 1.3, -1.3]) {
      const dx = ux * Math.cos(angle) - uz * Math.sin(angle), dz = uz * Math.cos(angle) + ux * Math.sin(angle);
      const x = foe.x + dx * reach, z = foe.z + dz * reach;
      // The eye may stand a little out over the parapet, never far.
      const out = Math.hypot(x - SQUARE.x, z - SQUARE.z) - SQUARE.r;
      if (out > 1.2 || Math.hypot(x - landing.x, z - landing.z) < 4) continue;
      // The Keeper as drawn stands on his landing, wherever the rules hold him meanwhile.
      scratch.set(x, land.height(foe.x, foe.z) + 1.7, z);
      if (cover(run, scratch, { x: landing.x, y: land.height(landing.x, landing.z), z: landing.z })) continue;
      const fit = fitLow({ x, z }, foe, landing, aspect);
      if (fit.lens > widest) continue;
      // Square on to his face first; then the narrower lens; out over the rim only if it must.
      // From too near he towers: a tall screen would rather step aside than stand under him.
      const cost = Math.abs(angle) * 40 + fit.lens * (portrait ? .4 : .8) + Math.max(0, out + 1.2) * 6 + Math.max(0, 9.5 - reach) * (portrait ? 9 : 3);
      if (cost < best) { best = cost; eye = { x, z, fit }; }
    }
    if (!eye) {
      const x = foe.x + ux * 9, z = foe.z + uz * 9;
      eye = { x, z, fit: fitLow({ x, z }, foe, landing, aspect) };
    }
    kept[shape] = eye;
  }
  const { yaw, pitch, lens } = eye.fit;
  lowShot.at.set(eye.x, land.height(foe.x, foe.z) + 1.7, eye.z);
  lowShot.to.set(eye.x + Math.sin(yaw) * 10, lowShot.at.y + Math.tan(pitch) * 10, eye.z + Math.cos(yaw) * 10);
  lowShot.lens = Math.min(portrait ? 86 : 70, lens);
  return lowShot;
}

// The whole statue's end (the accepted film's crane): a cut to his face in profile, close, from the side and the height
// the crane ends at (CRANE.near metres from the face, looking down as the end does), the Keeper beside the head; from
// his line one calm pull straight back and up to CRANE.end metres, until the whole of him lies in the picture. The side
// is chosen once per end: the side his face is turned to, nothing between the lens and the face (the planted forearm,
// the rim's statues), the eye over the square. A tall screen ends looking down his length from beyond the crown (he runs
// up the picture); a wide one across it.
export const CRANE = { end: 11, near: 5.8, lean: .2, square: .8, margin: 1.22 };
// With reduced motion the crane is one cut, halfway through its pull, from the close shot to the wide one.
export const CALM_CUT = Math.round((END.rest + END.crane) / 2);
const cranes = new WeakMap();
const craneDir = new THREE.Vector3(), craneRight = new THREE.Vector3(), craneUp = new THREE.Vector3();
/** The lens and the aim that hold `points` ([x, y, z]) from `eye` with a margin, around the reference aim `to`. */
function fitPoints(eye, to, points, aspect, margin) {
  craneDir.subVectors(to, eye).normalize();
  craneRight.crossVectors(craneDir, vertical).normalize();
  craneUp.crossVectors(craneRight, craneDir);
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
  for (const [x, y, z] of points) {
    scratch.set(x, y, z).sub(eye);
    const depth = Math.max(.1, scratch.dot(craneDir)), a = Math.atan(scratch.dot(craneRight) / depth), v = Math.atan(scratch.dot(craneUp) / depth);
    left = Math.min(left, a); right = Math.max(right, a); low = Math.min(low, v); high = Math.max(high, v);
  }
  // Re-aim at the middle of the angles, then the lens that holds them (vertical degrees).
  const ya = (left + right) / 2, pa = (low + high) / 2, d = to.distanceTo(eye);
  const aim = eye.clone().addScaledVector(craneDir, d).addScaledVector(craneRight, Math.tan(ya) * d).addScaledVector(craneUp, Math.tan(pa) * d);
  const across = 2 * Math.atan(Math.tan((right - left) / 2) / aspect);
  return { aim, lens: Math.max(high - low, across) / RAD * margin };
}
/** The lens (vertical degrees) that holds `points` round a fixed aim, with a margin. */
function aroundLens(eye, to, points, aspect, margin) {
  craneDir.subVectors(to, eye).normalize();
  craneRight.crossVectors(craneDir, vertical).normalize();
  craneUp.crossVectors(craneRight, craneDir);
  let across = 0, high = 0;
  for (const [x, y, z] of points) {
    scratch.set(x, y, z).sub(eye);
    const depth = Math.max(.1, scratch.dot(craneDir));
    across = Math.max(across, Math.abs(scratch.dot(craneRight)) / depth);
    high = Math.max(high, Math.abs(scratch.dot(craneUp)) / depth);
  }
  return 2 * Math.atan(Math.max(high, across / aspect) * margin) / RAD;
}
/** Is the line from the eye to the point clear of the lying statue's other stones and of the rim's statues. */
function craneClear(run, eye, x, y, z) {
  const arm = run.story.guardian?.arm, target = { x, y, z };
  const lift = { x: eye.x, y: eye.y, z: eye.z };
  if (arm && stoneBetween(lift, { x, y: y - 1.15, z }, arm, (arm.r ?? 1) + .6, 3.4)) return false;
  if (STATUES.some(g => stoneBetween(lift, { x: target.x, y: target.y - 1.15, z: target.z }, g, 2.8 * g.size, 8.6 * g.size))) return false;
  return true;
}
function crane(run, foe, head, keeper, portrait, aspect) {
  const scene = run.story.guardian.collapse, body = lyingBody(foe, scene.side ?? 'l'), floor = land.height(head.x, head.z);
  const ux0 = body.b.x - body.a.x, uz0 = body.b.z - body.a.z, ul = Math.hypot(ux0, uz0) || 1, ux = ux0 / ul, uz = uz0 / ul;
  const rest = headRest(run), mid = { x: (body.a.x + body.b.x) / 2, z: (body.a.z + body.b.z) / 2 };
  const hy = head.y ?? floor + 2.8;
  const shots = s => {
    const nx = -uz * s, nz = ux * s;
    // End: over the flank (wide screens) or beyond the crown, a little aside (tall screens), high over him; the lens
    // holds his length with the arms beside him and the Keeper whole.
    const at1 = portrait
      ? new THREE.Vector3(mid.x + ux * 7.4 + nx * 2.4, floor + CRANE.end, mid.z + uz * 7.4 + nz * 2.4)
      : new THREE.Vector3(mid.x + ux * .8 + nx * 6.2, floor + CRANE.end, mid.z + uz * .8 + nz * 6.2);
    const whole = [];
    for (const k of [-.18, .25, .6, 1.12]) for (const side of [-1, 1]) {
      const r = k > 1 ? 1.3 : body.r * .95;
      whole.push([body.a.x + ux0 * k - uz * side * r, floor + (k > 1 ? hy - floor : 2.6), body.a.z + uz0 * k + ux * side * r]);
    }
    whole.push([keeper.x, floor, keeper.z], [keeper.x, floor + 1.9, keeper.z]);
    const end = fitPoints(at1, new THREE.Vector3(mid.x * .7 + head.x * .3, floor + 1.2, mid.z * .7 + head.z * .3), whole, aspect, CRANE.margin);
    // Start: on the line from the head to the end's eye (the same side, the same look down), only close: head, collar,
    // clasp and the whole Keeper beside them fill the picture. The film is then one calm pull straight back and up.
    // (square beside the head, not over his chest: the way to the end's eye without its run along his length)
    const back = at1.clone().sub(new THREE.Vector3(head.x, hy, head.z));
    back.addScaledVector(new THREE.Vector3(ux, 0, uz), -(back.x * ux + back.z * uz) * (portrait ? 0 : CRANE.square)).normalize();
    const at0 = new THREE.Vector3(head.x, hy, head.z).addScaledVector(back, portrait ? CRANE.near + 1 : CRANE.near);
    const face = [[head.x + ux * 1, hy + .4, head.z + uz * 1], [head.x - ux * 1.6, hy - .4, head.z - uz * 1.6]];
    // (it looks a little toward where the end will look, so the pull hardly turns)
    const to0 = new THREE.Vector3(head.x, hy, head.z).lerp(new THREE.Vector3(keeper.x, floor + 1, keeper.z), .3).lerp(end.aim, CRANE.lean);
    const lens0 = Math.min(portrait ? 84 : 60, aroundLens(at0, to0, [...face, [keeper.x, floor - .05, keeper.z], [keeper.x, floor + 2.05, keeper.z]], aspect, 1.12));
    return { at0, to0, lens0, at1, to1: end.aim, lens1: end.lens, nx, nz };
  };
  // The side, once per end: nothing before the face or the Keeper, the eye over the square, the face turned to it.
  if (!cranes.has(scene)) {
    let best = null;
    for (const s of [1, -1]) {
      const c = shots(s);
      let cost = 0;
      if (!craneClear(run, c.at0, head.x, hy, head.z) || !craneClear(run, c.at0, keeper.x, floor + 1.4, keeper.z)) cost += 10;
      if (!craneClear(run, c.at1, mid.x, floor + 1.5, mid.z)) cost += 4;
      // (high over the parapet it may stand out over the air a little; not out past the rim's great statues)
      for (const p of [c.at0, c.at1]) cost += Math.max(0, Math.hypot(p.x - SQUARE.x, p.z - SQUARE.z) - SQUARE.r - 5) * 2;
      if (rest && rest.dx * c.nx + rest.dz * c.nz < 0) cost += 12;
      if (!best || cost < best.cost) best = { cost, s };
    }
    cranes.set(scene, best.s);
  }
  return shots(cranes.get(scene));
}
/** Where the eye goes as the scene gives the Keeper back: behind him, toward the stair, over clear ground (nothing of
 * him between the eye, wherever the play's eye stands behind the Keeper, and the Keeper). */
const giveBacks = new WeakMap();
function giveBackYaw(run, foe, keeper) {
  const scene = run.story.guardian.collapse;
  if (giveBacks.has(scene)) return giveBacks.get(scene);
  const body = lyingBody(foe, scene?.side ?? 'l');
  const toStair = Math.atan2(0 - keeper.x, STAIR.from - keeper.z);
  let best = toStair, most = -Infinity;
  for (let i = 0; i <= 12; i++) for (const sign of i ? [1, -1] : [1]) {
    const a = toStair + sign * i * 15 * RAD, at = k => ({ x: keeper.x - Math.sin(a) * k, z: keeper.z - Math.cos(a) * k }), far = at(14.5);
    // (from a step behind him: he himself stands at the crown)
    const gap = planeGap(body, at(1.5), far) - body.r;
    if (gap > .8 && Math.hypot(far.x - SQUARE.x, far.z - SQUARE.z) <= SQUARE.r + 6) { best = a; break; }
    if (gap > most) { most = gap; best = a; }
  }
  giveBacks.set(scene, best);
  return best;
}
/** The nearest distance on the ground from the lying statue's line to a point (or a segment p-q). */
function planeGap(body, p, q = p) {
  let best = Infinity;
  for (let k = 0; k <= 1; k += .125) {
    const x = p.x + (q.x - p.x) * k, z = p.z + (q.z - p.z) * k;
    const dx = body.b.x - body.a.x, dz = body.b.z - body.a.z, l2 = dx * dx + dz * dz || 1;
    const c = Math.max(0, Math.min(1, ((x - body.a.x) * dx + (z - body.a.z) * dz) / l2));
    best = Math.min(best, Math.hypot(x - body.a.x - dx * c, z - body.a.z - dz * c));
  }
  return best;
}

export function vigilShot(run, rig, hero, real, calm) {
  const shot = rig.shot, portrait = rig.camera.aspect < 1;
  const foe = run.stepName === 'colossus' || run.stepName === 'king' ? fightFoe(run) : null;
  let want = 0, key;
  if (foe?.type === 'colossus') {
    if (foe.state === 'wake' && foe.stateTick >= 168 && !shot.braced) { shot.braced = true; rig.shake?.(.85); }
    if (foe.state === 'wake' && foe.stateTick < 168) shot.braced = false;
    if (foe.state === 'wake') {
      const t = foe.stateTick;
      const shift = Math.hypot(foe.x - (SQUARE.r - foe.radius - .6), foe.z) * smoothstep(222, 270, t);
      // Look from just behind the Keeper at the rising stone. Both silhouettes stay on the low eye's line.
      const dx = foe.x - shift - hero.x, dz = foe.z - hero.z, d = Math.hypot(dx, dz) || 1;
      shot.at.set(hero.x - dx / d * 5, hero.y + 1.9, hero.z - dz / d * 5);
      shot.to.set(hero.x + dx / d * 8, hero.y + 3.4, hero.z + dz / d * 8);
      shot.lens = portrait ? 61 : 57;
      want = smoothstep(0, 20, t) * (1 - smoothstep(218, 270, t));
      key = 'entrance';
    } else if (foe.state === 'caught') {
      const t = foe.stateTick;
      const dx = hero.x - foe.x, dz = hero.z - foe.z, gap = Math.hypot(dx, dz) || 1;
      const fx = dx / gap, fz = dz / gap;
      const mx = hero.x - fx * Math.min(gap * .5, 2), mz = hero.z - fz * Math.min(gap * .5, 2);
      const side = portrait ? 8.4 : 6.6;
      // Choose the side toward the square, away from the parapet and the other statues.
      const sign = mx * fz - mz * fx >= 0 ? 1 : -1;
      shot.at.set(mx - fz * side * sign + fx * 1.4, hero.y + 1.45, mz + fx * side * sign + fz * 1.4);
      shot.to.set(mx, hero.y + 2.55, mz);
      shot.lens = portrait ? 86 : 59;
      want = smoothstep(10, 27, t) * (1 - smoothstep(122, 145, t));
      key = 'catch';
    } else if (foe.state === 'finish') {
      const t = foe.stateTick, pose = finishPose(run, hero, 0, finishShotPose);
      const fx = Math.sin(pose.yaw), fz = Math.cos(pose.yaw);
      const brow = pose.brow, from = run.story.guardian.from ?? hero;
      const far = portrait ? smoothstep(8, 16, Math.hypot(brow.x - from.x, brow.z - from.z)) : 0;
      // A long leap in portrait starts with both actors in view, then comes back to the impact eye.
      const pull = far * Math.max(0, Math.hypot(brow.x - pose.x, brow.z - pose.z) - 2);
      const side = (from.z < foe.z ? 1 : -1) * ((portrait ? 10.5 : 8.5) + pull * 1.2);
      const along = 3.5 - pull * .35;
      shot.at.set(pose.x - fx * along - fz * side, pose.y + 1.45, pose.z - fz * along + fx * side);
      if (cover(run, shot.at)) {
        scratch.set(pose.x - fx * along + fz * side, pose.y + 1.45, pose.z - fz * along - fx * side);
        if (!cover(run, scratch)) shot.at.copy(scratch);
      }
      // If the leap comes in from an unusual angle, keep the eye on the square side of the stone.
      finishBounds.center.set(foe.x, land.height(foe.x, foe.z) + 4.5, foe.z);
      if (finishBounds.containsPoint(shot.at)) {
        const { center, radius } = finishBounds;
        shot.at.x = center.x - Math.sqrt(radius ** 2 - (shot.at.y - center.y) ** 2 - (shot.at.z - center.z) ** 2) - .2;
      }
      shot.to.set((pose.x + brow.x) * .5, (pose.y + 1.25 + brow.y) * .5, (pose.z + brow.z) * .5);
      shot.lens = (portrait ? 61 : 42) + (portrait ? 24 : 12) * (1 - smoothstep(30, 48, t)) + pull;
      want = smoothstep(12 * (1 - far), 32 - 17 * far, t) * (1 - smoothstep(62, 92, t));
      if (run.story.guardian.collapse) {
        // After the stillness the eye comes down low behind the Keeper on his landing and a little aside: the giant's
        // head and chest whole against the sky, the Keeper small before him. It holds there, without a cut, through the
        // gold, the look down and the fall; it drifts a little nearer as he goes.
        const reveal = smoothstep(END.slowUntil + 6, END.gold + 10, t), landing = run.story.guardian.landing ?? pose;
        const low = lowEye(run, foe, landing, portrait, rig.camera.aspect);
        const drift = smoothstep(END.gold, END.dust + 30, t);
        // The picture is measured to hold him: it drifts only a little nearer.
        scratch.copy(low.at).lerp(low.to, drift * .03);
        shot.at.lerp(scratch, reveal);
        shot.to.lerp(low.to, reveal);
        shot.lens = THREE.MathUtils.lerp(shot.lens, low.lens - drift * .5, reveal);
        // The whole statue falls to a side: as he goes the eye turns after him to his whole lying length, a little wider.
        const fallen = run.story.guardian.collapse.head;
        if (fallen) {
          const lie = smoothstep(END.knee, END.fallUntil + 20, t), y = land.height(foe.x, foe.z);
          scratch.set(foe.x * .45 + fallen.x * .55, y + 2.2, foe.z * .45 + fallen.z * .55);
          shot.to.lerp(scratch, lie * (portrait ? .3 : .6));
          shot.lens += (portrait ? 3 : 6) * lie;
          // As the dust settles the Keeper sets off round the crown: the eye keeps him.
          const walk = smoothstep(END.dust - 10, END.dust + 40, t);
          if (walk > 0) { scratch.set(pose.x, pose.y + 1.2, pose.z); shot.to.lerp(scratch, .45 * walk); shot.lens += 4 * walk; }
        }
        want = smoothstep(12 * (1 - far), 32 - 17 * far, t) * (1 - smoothstep(END.total - 24, END.total, t));
        // The head as the view laid it; without a picture of him (a test of the eye alone), where the rules say it lies.
        const ruled = run.story.guardian.collapse.head;
        const head = fallenHead(run) ?? (ruled ? { x: ruled.x, y: land.height(ruled.x, ruled.z) + 2.8, z: ruled.z } : null), rest = headRest(run);
        const keeperEnd = run.story.guardian.keeperEnd;
        if (head && keeperEnd && t >= END.head) {
          // The whole statue: the crane (CRANE). Held still on the face while the Keeper walks into the picture and
          // stands; from his line it rises, slowly in and out, until the whole of him lies in the picture.
          // With reduced motion (calm) there is no crane: the close shot holds, then one cut to the wide one halfway.
          const c = crane(run, foe, head, keeperEnd, portrait, rig.camera.aspect);
          const k = calm ? (t >= CALM_CUT ? 1 : 0) : glide(END.rest, END.crane, t);
          shot.at.lerpVectors(c.at0, c.at1, k);
          shot.to.lerpVectors(c.to0, c.to1, k);
          shot.lens = c.lens0 + (c.lens1 - c.lens0) * k;
          // Once he stands at the head the Keeper never leaves the rising picture: the lens opens for him if it must.
          if (t >= END.keeper) shot.lens = Math.min(portrait ? 84 : 66, Math.max(shot.lens, aroundLens(shot.at, shot.to,
            [[keeperEnd.x, head.y - 2.7, keeperEnd.z], [keeperEnd.x, head.y - .6, keeperEnd.z]], rig.camera.aspect, 1.08)));
          // A breath of a push in while it holds on the face.
          if (!calm) shot.at.lerp(shot.to, .04 * smoothstep(END.head, END.rest, t) * (1 - k));
          // The way back to play: a clean cut on the scene's last tick to the play's eye behind the Keeper, toward the
          // stair, over clear ground; it is set there (settled) while the crane still hides it, never flown down through him.
          want = t >= END.total - 1 ? 0 : 1;
          if (t >= END.crane - 30) rig.settleTo?.(giveBackYaw(run, foe, keeperEnd));
          key = 'finish';
          shot.on = allowCut(run, key, calm ? (want > .5 ? 1 : 0) : want);
          shot.free = true;
          return;
        }
        if (head && rest && t >= END.head) {
          // A cut to the calm face on its cheek, the eye low and near; two seconds, then the eye draws back and aside
          // until the Keeper stands whole beside it as he says his farewell.
          // (the whole statue's Keeper walks in from beyond the crown: the eye has him by END.keeper)
          const back = run.story.guardian.keeperEnd ? smoothstep(END.keeper - 50, END.keeper + 10, t) : smoothstep(END.keeper, END.rest + 10, t), side = portrait ? .25 : .55;
          // (the whole statue's head lies high on his broad shoulders: the eye stands further off along the face's look and
          // above it, clear of the shoulder, never under the stone)
          const lying = !!run.story.guardian.keeperEnd, first = lying ? 4.6 : HEAD_EYE;
          const near = first + (HEAD_TWO - first) * back, x = rest.sx * side * back, z = rest.sz * side * back;
          const eyeY = lying ? head.y + 1.5 + .4 * back : land.height(head.x, head.z) + .85 + .3 * back;
          shot.at.set(head.x + rest.dx * near + x, eyeY, head.z + rest.dz * near + z);
          // The whole statue's end: the Keeper has walked to the head (keeperEnd). The eye draws back to the far side of
          // the face from him, a little aside, so the face and the Keeper beyond it share the picture on any screen.
          const keeper = run.story.guardian.keeperEnd ?? landing;
          if (run.story.guardian.keeperEnd) {
            // The eye draws back along the face's own look and up, to the face and the Keeper beyond the crown.
            scratch.set(head.x + rest.dx * (HEAD_TWO + 1), head.y + 1.6, head.z + rest.dz * (HEAD_TWO + 1));
            shot.at.lerp(scratch, back);
            shot.to.set(head.x + (keeper.x - head.x) * .5 * back, head.y + .02 + .6 * back, head.z + (keeper.z - head.z) * .5 * back);
          } else {
            const k = back * .5;
            shot.to.set(head.x + (keeper.x - head.x) * k, head.y + .02 + (.55 + (portrait ? .1 : 0)) * back, head.z + (keeper.z - head.z) * k);
          }
          shot.lens = portrait ? 60 + 8 * back : 40 + 4 * back;
          // A slow push in through the held face.
          shot.at.lerp(shot.to, .06 * smoothstep(END.head, END.keeper, t) * (1 - back));
        }
      }
      key = 'finish';
    }
  } else if (foe?.type === 'shadow') {
    const t = foe.stateTick, y = land.height(foe.x, foe.z);
    const dx = hero.x - foe.x, dz = hero.z - foe.z, gap = Math.hypot(dx, dz) || 1;
    const fx = dx / gap, fz = dz / gap;
    if (foe.state === 'wake' && run.story.wakeAt !== null) {
      shot.at.set(foe.x + 3.2, y + 1.55, foe.z + 11);
      shot.to.set(foe.x, y + 4.0, foe.z);
      shot.lens = portrait ? 76 : 57;
      want = smoothstep(0, 18, t) * (1 - smoothstep(foe.stateTicks * .7, foe.stateTicks, t));
      key = 'entrance';
    } else if (foe.state === 'catch' || foe.state === 'tell' && foe.move === 'last') {
      const catching = foe.state === 'catch';
      if (catching && gap > 14) { shot.on = 0; return; }
      const focusGap = gap;
      let side = fx > 0 ? 1 : -1, along = 3;
      const back = Math.max(portrait ? 12 : 8, Math.min(22, focusGap * (portrait ? 1.5 : .85)));
      const mx = foe.x + fx * focusGap * .5, mz = foe.z + fz * focusGap * .5;
      const bottom = Math.min(y, hero.y), top = Math.max(y + 5.7, hero.y + 2.1);
      const height = (bottom + top) * .5 - .9;
      let hx, hz;
      if (catching) {
        // The raised hammer is behind the Keeper at close range, or in the King's right hand from afar.
        const near = closeCatch(run, foe), reach = near ? gap + 1.1 : 2.1, hand = near ? 0 : .9;
        hx = foe.x + fx * reach - fz * hand; hz = foe.z + fz * reach + fx * hand;
        const clearance = (s, a) => fireClearance(mx + fx * a - fz * s * back,
          Math.max(COURT.north + .8, mz + fz * a + fx * s * back), hx, hz);
        let best = clearance(side, along);
        if (best < .12) {
          const preferred = side;
          for (const a of [3, 5, 1]) for (const s of [preferred, -preferred]) {
            const gap = clearance(s, a);
            if (gap > best) { best = gap; along = a; side = s; }
          }
        }
      }
      shot.at.set(mx + fx * along - fz * side * back, height, Math.max(COURT.north + .8, mz + fz * along + fx * side * back));
      shot.to.set(mx, (bottom + top) * .5, mz);
      if (catching && gap <= 3) {
        chooseCatchEye(shot, hero, fx, fz, mx, mz, height, back, side, along, hx, hz);
        // Keep the raised hammer close to the centre of the close shot.
        shot.to.x += (hx - mx) * .25;
        shot.to.z += (hz - mz) * .25;
      }
      shot.lens = portrait ? 78 : 57;
      want = smoothstep(0, catching ? 12 : 16, t) * (1 - smoothstep(catching ? 57 : foe.stateTicks - 12, foe.stateTicks, t));
      key = catching ? 'catch' : 'last';
      if (catching) {
        // The hammer's film (takings.js): a wide two-shot that slowly pushes in; a cut on the squeeze to the King close,
        // the claw, the hammer head and his eyes in one frame; the Keeper's face for half a second at the burst; the
        // King again as the fire runs into him; then back over the Keeper's shoulder, the King clear beside him, and
        // into the play's eye. Reduced motion: no push.
        const B = TAKINGS[run.story.taking ?? 'hammer'], cut = shotAt(B, t);
        // A clean cut into the film on its first tick, never a swoop from the play's eye: the pair stands in the film's
        // place from that tick on (script.js), and the play's eye must not show them jump there.
        want = cut < 4 ? 1 : 1 - smoothstep(B.back, foe.stateTicks, t);
        // Its last tick the pair stands back where it stood (the film's place is not theirs): a clean cut to the play's eye.
        if (t >= foe.stateTicks - 1) want = 0;
        // From the side away from his catching hand: the claw stands beside his face, never before it.
        const side = -1;
        if (cut === 0) {
          const push = calm ? 0 : .06 * smoothstep(0, B.cuts[1], t);
          shot.at.lerp(shot.to, push);
        } else if (run.story.taking === 'fire' && cut === 1 && t < B.drink) {
          // The flame's one staging, the two face to face and the blade between them: the catch's own two-shot from the
          // Keeper's side (chosen above), the King's face and the burning blade toward us. (An eye square to their line
          // from his back had shown the King's back wherever the stone let it stand.)
        } else if (run.story.taking === 'dawn' && cut === 1 && t >= B.wide) {
          // The Dawn's one picture: wide, side-on and low from the open side, both nearly silhouettes in the rose light
          // from his ribs, the arc between them, the square and the sky round them; it falls dark at shut.
          const mx = (hero.x + foe.x) / 2, mz = (hero.z + foe.z) / 2, apart = Math.hypot(foe.x - hero.x, foe.z - hero.z);
          closeAim.set(mx, y + 2.6, mz);
          for (const s of [1, -1]) {
            closeEye.set(mx - fz * s * (apart * 1.5 + 5), y + .9, mz + fx * s * (apart * 1.5 + 5));
            if (framed(shot, closeEye, closeAim, portrait ? 78 : 46)) break;
          }
        } else if ((run.story.taking === 'dawn' || run.story.taking === 'fire') && (cut === 1 || cut === 3)) {
          // Close on him with dark sky behind, not the lit door: from his side, the court's parapet and the sky beyond.
          closeAim.set(foe.x, y + 3.5, foe.z);
          let ok = false;
          for (const s of [1, -1]) {
            closeEye.set(foe.x + s * 4.6, y + 2.6, foe.z + 1.2);
            if ((ok = framed(shot, closeEye, closeAim, portrait ? 62 : 48))) break;
          }
          if (!ok) { closeEye.set(foe.x + fx * 4.6 - fz * side * 2.8, y + 2.7, foe.z + fz * 4.6 + fx * side * 2.8); framed(shot, closeEye, closeAim, portrait ? 60 : 46); }
        } else if (cut === 1 || cut === 3) {
          closeEye.set(foe.x + fx * 4.6 - fz * side * 2.8, y + 2.7, foe.z + fz * 4.6 + fx * side * 2.8);
          // (The spear stands in his chest: the eye takes the chest and the face.)
          if (run.story.taking === 'spear' || run.story.taking === 'dawn') closeAim.set(foe.x, y + 3.5, foe.z);      // the chest: the spear, the open ribs
          else closeAim.set(foe.x * .7 + hx * .3, y + 4.2, foe.z * .7 + hz * .3);
          framed(shot, closeEye, closeAim, portrait ? 60 : run.story.taking === 'spear' || run.story.taking === 'dawn' ? 46 : 40);
        } else if (cut === 2 && run.story.taking === 'fire') {
          // The stump, from his front at chest height (never from inside him): the broken blade upright before his face,
          // the ember breathing in its edge, his eyes on it: the sister of the ending's spark between two profiles.
          // From his side in profile at chest height (the King stands too near for an eye before him): the stump upright
          // before his face, his eyes on it, the King's dark shape beyond: the sister of the ending's 15a.
          closeAim.set(hero.x - fx * .1, hero.y + 1.45, hero.z - fz * .1);
          for (const s of [side, -side]) {
            closeEye.set(hero.x + fz * s * 2.1 + fx * .9, hero.y + 1.5, hero.z - fx * s * 2.1 + fz * .9);
            if (framed(shot, closeEye, closeAim, portrait ? 56 : 34)) break;
          }
        } else if (cut === 2) {
          // The Keeper's face and raised hands as the stone bursts: from between them, a little to the side.
          // Chest to hair, a little below his eyes, from the burst's side (front left of him).
          // (In the Dawn's film he is down on one knee: the eye goes down with him.)
          const kneel = run.story.taking === 'dawn' ? .5 : 0, off = run.story.taking === 'dawn' ? 1.6 : 2.1;      // (closer on his face there)
          closeEye.set(hero.x - fx * off + fz * side * .7, hero.y + 1.3 - kneel, hero.z - fz * off - fx * side * .7);
          closeAim.set(hero.x, hero.y + 1.62 - kneel, hero.z);
          framed(shot, closeEye, closeAim, portrait ? 50 : 32);
        } else {
          // Over the Keeper's shoulder, wide enough that the King stands clear beside him, 5-6 m apart.
          closeAim.set(hero.x * .45 + foe.x * .55, y + 2.1, hero.z * .45 + foe.z * .55);
          for (const s of [side, -side]) {
            closeEye.set(hero.x + fx * 3.6 + fz * s * 1.5, hero.y + 2.1, hero.z + fz * 3.6 - fx * s * 1.5);
            if (framed(shot, closeEye, closeAim, portrait ? 66 : 46)) break;
          }
        }
      }
    }
  }
  // Reduced motion: a shot is cut to and from, never blended.
  shot.on = allowCut(run, key, calm ? (want > .5 ? 1 : 0) : want);
  shot.free = true;
}
