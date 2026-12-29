import { givenCount } from '../arsenal.js';
// What the Keeper's body shows of a blow, without three.js: which weapon is in the hand, where in its clip a blow
// stands at a tick, how brightly his hair and arms burn for the powers left, and whether a cape is worn.
// Everything here reads the arsenal record (move.name, weapon, times, motion) and the model's own clip table.
import { POWERS, burning, stage as stageOf } from '../arsenal.js';

/** The clip of each blow, by the record's name. A plunge has two: the rise holds through the fall, the landing plays from the ground. */
export const BLOW_CLIPS = { slash: 'Slash', backslash: 'Backslash', whirl: 'Whirl', smash: 'Smash', lunge: 'Lunge', plunge: 'PlungeLand', dawn: 'Dawn',
  throw: 'Throw', crack: 'Crack', thrust: 'Thrust', rise: 'Rise', sweep: 'Sweep', launch: 'Launch',
  air1: 'Air1', air2: 'Air2', air3: 'Air3', storm: 'Storm', wheel: 'Wheel', heave: 'Heave', ram: 'Ram', dive: 'DiveLand', upswing: 'Upswing' };
/**
 * keeper-weapons: the clip of a blow record. The hammer's chain reads right, round, left: its third smash (`at` 2) has
 * its own diagonal from the left shoulder, and the great smash of tap tap hold (`heavy`) its own body, the Earth Breaker.
 */
export const clipOf = move => move.name === 'smash' && move.heavy ? 'Breaker' : move.name === 'smash' && move.at === 2 && move.weapon === 'hammer' && !move.opens ? 'SmashLeft' : BLOW_CLIPS[move.name];
/** A blow from the air holds its rise while he hangs and falls, then plays its landing. */
const RISE = { plunge: 'PlungeRise', dive: 'DiveRise' };
/** Until a blow has its own clip in the model, it plays the nearest of the old ones. */
const STAND_IN = { Throw: 'Lunge', Crack: 'Smash', Thrust: 'Lunge', Rise: 'Slash', Sweep: 'Whirl', Launch: 'Slash',
  Air1: 'Slash', Air2: 'Backslash', Air3: 'Slash', Storm: 'Lunge', Wheel: 'Whirl',
  Heave: 'Whirl', Ram: 'Lunge', DiveLand: 'PlungeLand', DiveRise: 'PlungeRise', Upswing: 'Launch', SmashLeft: 'Smash', Breaker: 'Smash' };
/** The record's weapon names and the model's weapon nodes. The Dawn is the light of his empty hands. */
export const WEAPON_NODES = { sword: 'KeeperSword', spear: 'KeeperSpear', hammer: 'KeeperHammer', dawn: null };

/** The weapon in the hand now: the current blow's while he strikes, the sword otherwise. */
// A blow's own weapon while it strikes; between blows the weapon the player holds (keeper-weapons), else the sword.
export const weaponOf = hero => hero.state === 'strike' && hero.move ? hero.move.weapon : hero.weapon ?? 'sword';

/**
 * Where in its clip a blow stands, `f` ticks (with the fraction between ticks) after it began. The clip is bent so that
 * its contact (the table's hit..done) falls exactly on the record's active ticks. The clips are made one frame a tick,
 * their anticipation, snap and follow-through drawn in them, so each part plays straight through at the game's pace.
 * `f` counts from the start of the blow's first tick, so contact spans f = windup .. windup + active: in the picture
 * that is the hero's stateTick - 1 + mix. `rising`: a plunge still in the air (its strikePhase is 'windup').
 * Returns { clip, at } with `at` a share of the clip's length.
 */
export function blowPhase(blows, move, f, rising = f < move.times[0]) {
  const [windup, active, recovery] = move.times;
  if (move.motion === 'plunge' && rising) {
    // The rules hold the tick just before contact while he hangs and falls: the raised hammer holds with it.
    let clip = RISE[move.name] ?? 'PlungeRise';
    if (!blows[clip]) clip = STAND_IN[clip] ?? 'PlungeRise';
    const rise = blows[clip];
    return { clip, at: rise.end * Math.min(1, Math.max(0, f) / Math.max(1, windup - 1)) };
  }
  // A body without this blow's timing (the Keeper's model playing young Halden's counter) takes a stand-in, then a plain one.
  let clip = clipOf(move);
  if (!blows[clip]) clip = STAND_IN[clip] ?? 'Slash';
  const b = blows[clip] ?? { hit: .45, done: .55, end: .9 };
  if (move.motion === 'plunge') f = Math.max(f, windup);
  if (f < windup) {
    const x = Math.max(0, f) / windup;
    return { clip, at: b.hit * x };
  }
  if (f < windup + active) {
    const x = (f - windup) / active;
    return { clip, at: b.hit + (b.done - b.hit) * x };
  }
  const x = Math.min(1, (f - windup - active) / recovery);
  return { clip, at: b.done + (b.end - b.done) * x };
}

/**
 * How brightly the Keeper's body burns: each power the Hollow King takes dims hair and arms by a share, all four gone
 * leaves them dark; the sword is steel without its fire. Missing powers (a place without them) burn whole.
 */
export function glowOf(powers) {
  if (!powers) return { hair: 1, arms: 1, steel: false };
  const left = POWERS.filter(name => powers[name] !== false).length / POWERS.length;
  return { hair: left, arms: left, steel: powers.fire === false };
}

/** The cape is worn unless the story takes it: `run.story.cape === false` hides it (the story lane sets it). */
export const capeOn = story => story?.cape !== false;

/**
 * Tavi's sword by the fires lit, from the shard to Halden's sword (tavi-growth.png, left to right): its length and width
 * as shares of the Keeper's blade, how brightly its gold spiral burns, whether it has a guard and the gold heart.
 */
export const TAVI_BLADES = [
  // metres: the blade from the grip, so the five read apart from behind at phone size: a stub, a forearm, a leg,
  // hip-high, almost his height.
  { name: 'shard', length: .34, metres: .19, width: .78, glow: 0, guard: false, heart: false, broken: true },
  // Each fire adds at least a quarter metre of steel, so its growth is seen from the fight's camera.
  { name: 'short', length: .55, metres: .55, width: .85, glow: .15, guard: false, heart: false, broken: false },
  { name: 'long', length: .74, metres: .8, width: .92, glow: .55, guard: true, heart: false, broken: false },
  { name: 'full', length: .9, metres: 1.05, width: 1, glow: .8, guard: true, heart: false, broken: false },
  { name: 'halden', length: 1, metres: 1.3, width: 1.12, glow: 1, guard: true, heart: true, broken: false }
];

/** How brightly the lantern at his belt shines, by the fires lit: a glow at first, like the sun at the end. */
export const LANTERN = [.25, .45, .65, .85, 1.6];

/**
 * Everything Tavi's body shows of his growth, read from the run, without three.js: no screen sign says it, he does.
 * blade: one of TAVI_BLADES; burning: the blade is alight (the flame, or a flame it touched); back: what hangs on his
 * back; cracks: how brightly the gold cracks on his forearms glow (the hammer's); sun: the Dawn on his chest, and how
 * full; lantern: its light.
 */
export function taviLook(run) {
  const count = givenCount(run);
  const stage = Math.max(0, stageOf(run) - count), powers = run.powers ?? {};
  const empty = run.tale?.phase === 'temple' && ['crown', 'ascent', 'halden', 'let', 'dawn'].includes(run.stepName) || count === 4;
  const holding = run.hero?.state === 'strike' ? run.hero.move?.weapon : null;
  return {
    stage, blade: TAVI_BLADES[stage], burning: count < 3 && burning(run),
    back: { spear: count < 4 && Boolean(powers.spear) && holding !== 'spear', hammer: !count && Boolean(powers.hammer) && holding !== 'hammer' },
    cracks: !count && powers.hammer ? .6 + .4 * Math.min(1, stage / 4) : 0,
    sun: count < 2 && powers.dawn ? .35 + .65 * (run.charge ?? 0) : 0,
    // Empty until Flick goes into it (the shore, story.js `found`).
    lantern: empty || run.tale?.phase === 'shore' ? 0 : LANTERN[stage] * (run.tale?.quietUntil != null && !run.tale.mended ? .5 : 1)
  };
}

/** How far ahead of his body the grip is in a swing (metres): where the blade's reach begins. */
export const GRIP_AHEAD = .45;

/**
 * The part of the blade that is light, in metres from the tip of the steel: with the shard it reaches as far as the
 * rules' cut (`reach` from his centre); with each fire the steel grows and the light gets shorter; Halden's sword is
 * whole and has none. Only the picture: the rules' reach does not change.
 */
export function bladeLight(reach, stage, steel) {
  // Up to the third fire the light reaches the cut itself; the last sword is whole.
  return stage >= 4 ? 0 : Math.max(0, reach - GRIP_AHEAD - steel);
}
