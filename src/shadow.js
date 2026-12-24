// How the Shadow fights: which blow it picks, where the blow lands and what follows it. Rules only: enemies.js keeps the
// warnings and the hits, the vigil's script keeps the story, src/view/shadow.js draws it.
import { seeded } from './cards.js';
import { clamp, smoothstep } from './geometry.js';
import { groundOf } from './levels/ground.js';
import { COURT, STAIR } from './levels/vigil/land.js';

const PICK_SALT = 0x51d3a94b;
/** The blows it chooses from; the others come only after one of these, or by the story. */
export const PICKS = ['rake', 'sweep', 'leap', 'rush', 'breath', 'pillars'];
/** One claw brings the other, and the two fists end the row. */
const FOLLOWS = { rake: 'back', back: 'crush' };
/** When in its warning the body travels, as shares of it. In smoke or in the air nothing can touch it. */
const TRAVEL = { rake: [.68, .98], back: [.45, .96], crush: [.5, .92], leap: [.42, 1], rush: [.80, 1], last: [0, .8] };
export const AIRY = ['leap', 'rush'];

const gapTo = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const random = (run, e) => seeded(run.seed, PICK_SALT + e.picks++)();
const set = (e, state, ticks) => Object.assign(e, { state, stateTick: 0, stateTicks: ticks });

// The order the King takes the powers in: the same as POWERS in arsenal.js (not imported: the rules would import in a ring).
export const TAKES = ['hammer', 'spear', 'dawn', 'fire'];
const kingSpecs = new WeakMap();
export function specOf(run) {
  if (run.level !== 'vigil') return run.tuning.shadow;
  if (!kingSpecs.has(run.tuning)) kingSpecs.set(run.tuning, { ...run.tuning.shadow, ...run.tuning.king });
  return kingSpecs.get(run.tuning);
}

// The King stops at half health for the roar and at one health for the knees. His health takes no fire: the Keeper's
// own empty life bar does (src/levels/vigil/script.js).
export function floor(run, e) {
  return e.phase > 1 ? 1 : e.maxHp / 2;
}

export const newShadow = () => ({ move: 'rake', next: null, last: null, phase: 1, picks: 0, think: 0, chained: false, refusals: 0, airy: false, from: null, to: null });

/** How long each mark of a blow warns: shorter once it rages. */
export function warningTimes(spec, move, phase) {
  const { tell, times = [tell] } = spec[move];
  // Raging (phase 2) his wind-ups shorten; with every fire eaten (phase 3) shorter still.
  return phase > 1 && move !== 'last' ? times.map(t => Math.round(t * spec.rage.tell * (phase > 2 ? .85 : 1))) : times;
}

/** Whether a body of the King at p would stand over a hole, or so near one that the Keeper has no room at its brink:
 * where the bridge broke, the void lies south of its stub. */
export function overHole(run, e, p = e) {
  const ground = groundOf(run);
  return !!ground.hole && (ground.hole(p.x, p.z, run) || ground.hole(p.x, p.z + e.radius + 1, run));
}

/** How far it can go ahead, up to `far`: not over the edge, not past its leash. */
function room(run, e, far) {
  const ground = groundOf(run), { walk } = ground, { leash } = specOf(run);
  let free = 0;
  for (let d = .1; d <= far + 1e-9; d += .1) {
    const p = { x: e.x + e.fx * d, z: e.z + e.fz * d };
    if (walk(p.x, p.z) + e.radius > 0 || e.leashed && gapTo(e.home, p) > leash || overHole(run, e, p)) break;
    if (run.level === 'vigil' && ground.settle({ ...p }, e.radius, run.gates, run.solids).hit) break;
    free = d;
  }
  return free;
}

/** Where the blow lands, and where the body stands when it does. */
function aimShape(run, e) {
  const { hero } = run, spec = specOf(run), move = spec[e.move], gap = gapTo(e, hero);
  const [total, ...later] = warningTimes(spec, e.move, e.phase);
  const face = { fx: e.fx, fz: e.fz }, along = d => ({ x: e.x + e.fx * d, z: e.z + e.fz * d });
  const here = { x: e.x, z: e.z };
  if (e.move === 'rake' || e.move === 'back') {
    const to = along(room(run, e, clamp(gap - 1.9, 0, move.step)));
    return { to, marks: [{ kind: 'sector', ...to, ...face, r: move.reach, half: move.arc * Math.PI / 360, total }] };
  }
  if (e.move === 'crush' || e.move === 'leap') {
    const go = room(run, e, clamp(gap - move.short, 0, move.step)), spot = along(go + move.short);
    return { to: along(go), marks: [{ kind: 'circle', ...spot, ...face, r: move.reach, total }] };
  }
  if (e.move === 'rush') {
    const go = room(run, e, clamp(gap - move.short, 0, move.step));
    return { to: along(go), marks: [{ kind: 'line', ...here, ...face, width: move.width, length: go + move.claw, total }] };
  }
  if (e.move === 'sweep') return { to: here, marks: [{ kind: 'circle', ...here, ...face, r: move.reach, low: true, total }] };
  if (e.move === 'breath') return { to: here, marks: [{ kind: 'sector', ...here, ...face, r: move.reach, half: move.arc * Math.PI / 360, total }] };
  if (e.move === 'pillars') {
    // The first under the hero, the rest round him with a way out between them.
    const vigil = run.level === 'vigil';
    const turn = Math.atan2(e.fx, e.fz) + (vigil || !(e.picks % 2) ? Math.PI / 3 : 0), { walk } = groundOf(run);
    // In the vigil the nearest edge of the first pillar points away from the King's body.
    const offset = vigil ? move.reach * .55 : 0;
    const marks = [{ x: hero.x - e.fx * offset, z: hero.z - e.fz * offset }, ...later.map((_, i) => {
      const a = turn + i * 2 * Math.PI / later.length;
      let d = move.spread;
      while (d > 0 && walk(hero.x + Math.sin(a) * d, hero.z + Math.cos(a) * d) > -.5) d -= .25;
      return { x: hero.x + Math.sin(a) * d, z: hero.z + Math.cos(a) * d };
    })];
    return { to: here, marks: marks.map((spot, i) => ({ kind: 'circle', ...spot, ...face, r: move.reach, total: i ? later[i - 1] : total })) };
  }
  // A Keeper who stays off the King's arena gets the last blow struck from it, at the arena's brink and not on him.
  if (run.level === 'vigil' && run.story?.side && !run.story.arena) {
    const at = { x: e.x + e.fx * move.short, z: e.z + e.fz * move.short };
    return { to: here, marks: [{ kind: 'circle', ...at, ...face, r: move.reach, total }] };
  }
  const to = run.level === 'vigil' ? { x: hero.x, z: hero.z } : here;
  return { to, marks: [{ kind: 'circle', x: hero.x, z: hero.z, ...face, r: move.reach, forced: true, total }] };
}

export function aim(run, e) {
  const blow = aimShape(run, e);
  if (run.level === 'vigil') for (const mark of blow.marks) mark.harm = specOf(run)[e.move].harm;
  return blow;
}

/** The King's duel is never on the stair: while the Keeper keeps off the arena (story.side), the King keeps to it, even
 * for the last blow. A wall of his fire does the same once the Keeper is in (land.js FIRE_WALL). */
export function offStair(run, e) {
  const { story } = run;
  if (run.level !== 'vigil' || e.type !== 'shadow' || !story?.side || story.arena) return;
  if (story.side === 'court') e.z = Math.min(e.z, COURT.south - e.radius - .1);
  else e.z = Math.max(e.z, STAIR.from + e.radius + .1);
}

/** Moves the body through its warning: a step into the claw, a leap, a rush as smoke. */
export function travel(run, e) {
  const [from, until] = TRAVEL[e.move] ?? [0, 0];
  if (!until || !e.from) return;
  const k = e.stateTick / e.stateTicks, part = clamp((k - from) / (until - from), 0, 1);
  if (e.move === 'last') {
    // The last blow is the story's: it comes up to the hero wherever he goes.
    const { hero } = run, gap = gapTo(e, hero), { short } = specOf(run).last;
    if (gap > 1e-6) Object.assign(e, { fx: (hero.x - e.x) / gap, fz: (hero.z - e.z) / gap });
    if (run.level === 'vigil') {
      // A Keeper off the arena gets the blow from where the King stands: he does not move, so it lands where it was shown.
      if (run.story?.side && !run.story.arena) return;
      e.leashed = false;
      // Land short of the hero, closing the remaining gap even if he runs along the bridge.
      const go = Math.max(0, gap - short) / Math.max(1, e.stateTicks - e.stateTick + 1);
      const was = { x: e.x, z: e.z };
      e.x += e.fx * go;
      e.z += e.fz * go;
      offStair(run, e);
      if (overHole(run, e)) Object.assign(e, was);
      groundOf(run).settle(e, e.radius, run.gates, run.solids);
      e.airy = k < 1 && gapTo(e.from, e.to) > 8;
      return;
    }
    const go = room(run, e, Math.min(Math.max(0, gap - short), .16));
    e.x += e.fx * go;
    e.z += e.fz * go;
    return;
  }
  const s = AIRY.includes(e.move) ? part : smoothstep(0, 1, part);
  e.x = e.from.x + (e.to.x - e.from.x) * s;
  e.z = e.from.z + (e.to.z - e.from.z) * s;
  offStair(run, e);
  // A path sampled in room() can still graze a solid between two samples during the wind-up.
  if (run.level === 'vigil') {
    const at = groundOf(run).settle({ x: e.x, z: e.z }, e.radius, run.gates, run.solids);
    e.x = at.x;
    e.z = at.z;
  }
  e.airy = AIRY.includes(e.move) && part > 0 && part < 1;
}

/** Whether a blow can be used from here: the hero at the right distance, and nothing in the way of the body. */
function able(run, e, name, gap) {
  const { near = 0, far, short, claw, reach, step } = specOf(run)[name];
  if (gap < near || gap > far) return false;
  // A claw blow steps in first: against an edge it must still reach (the step is cut short there).
  if (name === 'rake' || name === 'back') return room(run, e, Math.max(0, Math.min(gap - 1.9, step))) + reach - .2 > gap;
  // A leap, a rush and the crush carry the body forward: against an edge or a bowl they must still reach.
  return !AIRY.includes(name) && name !== 'crush' || room(run, e, Math.min(gap - short, step)) + (claw ?? short + reach) > gap;
}

function choose(run, e, gap) {
  const spec = specOf(run);
  const from = PICKS.filter(name => name !== e.last && e.phase >= (spec[name].phase ?? 1) && able(run, e, name, gap));
  let left = random(run, e) * from.reduce((sum, name) => sum + spec[name].weight, 0);
  return from.find(name => (left -= spec[name].weight) < 0) ?? null;
}

/** Between blows: it stalks, closes in at a run, and asks for its next blow. Returns how it wants to move this tick. */
export function stalk(run, e, gap) {
  const spec = specOf(run), rage = e.phase > 1 ? spec.rage.speed : 1;
  if (e.think > 0) e.think--;
  // A queued blow is dropped when it cannot reach, the follow-up claws of a row too; the last blow always comes.
  if (e.next && PICKS.includes(e.next) && !able(run, e, e.next, gap)) e.next = null;
  // The next claw of a row that cannot reach ends the row: he stops to think, as after a lone blow.
  else if (e.next && e.next !== 'last' && !PICKS.includes(e.next) && !able(run, e, e.next, gap)) {
    e.next = null;
    e.think = Math.round((10 + random(run, e) * 16) / (e.phase > 1 ? 2 : 1));
  }
  if (!e.next && !e.think) e.next = choose(run, e, gap);
  const ready = e.next !== null && run.tick >= e.avoidUntil;
  if (ready) e.move = e.next;
  if (gap < 2.3) return { ready, speed: 0, side: 0 };
  // While it thinks it goes round the hero; from afar it runs him down.
  const side = e.think > 0 && gap < 6 ? (e.picks % 2 ? 1 : -1) : 0;
  return { ready, speed: (gap > 6 ? spec.stride : spec.speed) * rage, side };
}

/** The hero has no way out of this blow now: it thinks of another one. The next claw of a row waits for him a little. */
export function refused(e) {
  if (e.next === 'last' || !PICKS.includes(e.next) && ++e.refusals < 3) return;
  if (PICKS.includes(e.next)) e.last = e.next;
  e.next = null;
  e.refusals = 0;
}

/** What follows a blow that has landed: the other claw, an opening, or the next blow at once, oftener in its rage. */
export function afterBlow(run, e, events) {
  const spec = specOf(run), { move, castHit } = e, elapsed = e.stateTick, gap = gapTo(e, run.hero);
  const follow = FOLLOWS[move], open = spec[move].open;
  if (PICKS.includes(move)) e.last = move;
  e.from = e.to = null;
  e.airy = false;
  if (e.next === 'last') set(e, 'recover', spec.recover);
  else if (follow && !castHit && gap <= spec[follow].far) {
    e.next = follow;
    set(e, 'recover', spec.chain);
  } else if (open && !castHit) {
    // It may give up its rest and strike again at once, but never twice running.
    if (!e.chained && random(run, e) < (e.phase > 1 ? spec.rage : spec).link) {
      e.chained = true;
      set(e, 'recover', spec.chain);
    } else {
      e.chained = false;
      set(e, 'tired', open);
      events.push({ type: 'tired', id: e.id, enemyType: e.type, x: e.x, z: e.z });
    }
  } else {
    e.think = Math.round((10 + random(run, e) * 16) / (e.phase > 1 ? 2 : 1));
    set(e, 'recover', spec.recover);
  }
  e.stateTick = Math.min(elapsed, e.stateTicks - 1);
}
