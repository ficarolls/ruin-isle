// What the Keeper's body shows of a blow, without three.js: which weapon is in the hand, where in its clip a blow
// stands at a tick, how brightly his hair and arms burn for the powers left, and whether a cape is worn.
// Everything here reads the arsenal record (move.name, weapon, times, motion) and the model's own clip table.
import { POWERS } from '../arsenal.js';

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
  let clip = clipOf(move);
  if (!blows[clip]) clip = STAND_IN[clip] ?? 'Slash';
  const b = blows[clip];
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
