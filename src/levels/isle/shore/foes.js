// The shore's two foes (world.md "Враги", plan.md section 5), crowd shades with a way of their own (enemies.js ownWay):
//  - the Wrecker Crab carries half a ship's side as a shield, turned to the hero: blows from in front go into it and do
//    nothing; from behind, from above (a plunge), or once its shield has burned they land. It shoves with the shield
//    (white: a counter knocks it aside) and snaps a claw round it at the flank (white). A wall of water throws it on
//    its back: three seconds open.
//  - the Drowned shines a lantern like a friend. It casts its chain (violet, only get away): caught, the hero is pulled
//    to it over a second, unless he strikes, which breaks the chain; then it chops (white). The wall of water takes it
//    home under the sea.
// Rules only; their numbers are in src/tuning.js (`crab`, `drowned`).
import { distance, ownWay } from '../../../enemies.js';
import { groundOf } from '../../ground.js';
import { front } from './tide.js';
import { HOLE } from './land.js';

/** The Dawn's hole: no foe of the shore goes down into its light; at its rim it turns back. */
function shunLight(run, e) {
  const gap = Math.hypot(e.x - HOLE.x, e.z - HOLE.z), rim = HOLE.r + 2;
  if (gap >= rim) return false;
  const step = run.tuning[e.type].speed / 60, out = Math.max(gap, 1e-6);
  groundOf(run).slide(e, (e.x - HOLE.x) / out * step, (e.z - HOLE.z) / out * step, e.radius, run.gates, run.solids);
  return true;
}


/** Whether `from` stands in front of `e`, within its shield's half arc. */
const inFront = (e, from, half = 70) => {
  const d = distance(e, from);
  return d < 1e-6 || ((from.x - e.x) * e.fx + (from.z - e.z) * e.fz) / d > Math.cos(half * Math.PI / 180);
};

ownWay('crab', {
  step(run, e, events) {
    // Burning, its wooden shield burns away for good; on its back after a wall of water, it lies still.
    if (e.burn > run.tick && !e.shieldGone) e.shieldGone = true;
    if (e.blockedAt !== undefined && e.blockedAt !== e.blockTold) {
      e.blockTold = e.blockedAt;
      events.push({ type: 'shieldBlock', id: e.id, x: e.x + e.fx * e.radius, z: e.z + e.fz * e.radius });
    }
    if (e.flipped > run.tick) return true;
    if (e.state === 'move' && shunLight(run, e)) return true;
    // Hugged against its shield (too near for a blow anyone could step out of), it heaves the hero off with it.
    const hero = run.hero, gap = distance(e, hero);
    if (e.state === 'move' && !hero.air && gap < e.radius + run.tuning.hero.radius + .5 && inFront(e, hero)) {
      e.hugged = (e.hugged ?? 0) + 1;
      if (e.hugged >= run.tuning.crab.heave) {
        e.hugged = 0;
        const push = run.tuning.crab.heaveTo;
        groundOf(run).slide(hero, (hero.x - e.x) / gap * push, (hero.z - e.z) / gap * push, run.tuning.hero.radius, run.gates, run.solids);
        events.push({ type: 'heave', id: e.id, x: hero.x, z: hero.z });
      }
    } else e.hugged = 0;
    return false;
  },
  hurt(run, e, amount) {
    if (e.flipped > run.tick) return amount * run.tuning.crab.open;
    // Countered (its shove knocked aside: dizzy) it stands open, shield or not; and a moment after its own blow, the
    // shield still swung out (the second blind player hit it and never saw why nothing landed).
    if (e.state === 'dizzy' || e.state === 'recover') return amount;
    const hero = run.hero;
    // A blow from above (the plunge, a fall on it) or from behind lands whole; in front the shield takes it.
    if (e.shieldGone || hero.air || !inFront(e, hero)) return amount;
    e.shrugs = (e.shrugs ?? 0) + 1;
    // Seen and heard: a clank and sparks off the crate (the step tells it, it has the events).
    e.blockedAt = run.tick;
    // The shield took it: the crab does not flinch from it either (enemies.js flinch waits for flinchAt).
    e.flinchAt = Math.max(e.flinchAt ?? 0, run.tick + 1);
    return 0;
  }
});

ownWay('drowned', {
  step(run, e) {
    // Its chain broken, it stands a while with nothing to strike with.
    if (e.unarmed > run.tick) return true;
    if (e.state === 'move' && !e.pull && shunLight(run, e)) return true;
    const pull = e.pull;
    if (!pull) return false;
    const { hero } = run;
    // Struck while caught: the chain breaks; the Drowned stands unarmed a while.
    if (hero.state === 'strike' && hero.stateTick <= 1) {
      delete e.pull;
      e.unarmed = run.tick + run.tuning.drowned.unarmed;
      e.chainCut = (e.chainCut ?? 0) + 1;
      return true;
    }
    if (run.tick >= pull.until || hero.state === 'fallen' || hero.state === 'held') { delete e.pull; return false; }
    // Pulled toward it, along the ground, to a step before it.
    const gap = distance(e, hero), stop = run.tuning.drowned.pullTo;
    if (gap > stop) {
      const step = Math.min(gap - stop, run.tuning.drowned.pull / 60);
      groundOf(run).slide(hero, (e.x - hero.x) / gap * step, (e.z - hero.z) / gap * step, run.tuning.hero.radius, run.gates, run.solids);
    }
    return true;
  }
});

/** After harm: the chain's cast that landed on the hero catches him (the Drowned's own `pull`). */
export function chains(run, events) {
  for (const ev of events) {
    if (ev.type !== 'hurt' || ev.by !== 'drowned') continue;
    // The harm names the kind that struck: the Drowned whose chain is landing now is the one.
    const e = run.enemies.find(f => f.type === 'drowned' && f.move === 'hook' && f.state === 'strike' && distance(f, run.hero) <= 9.5);
    if (!e || e.unarmed > run.tick) continue;
    e.pull = { until: run.tick + run.tuning.drowned.pullTicks };
    // Who is caught by the chain and goes into the deep water by it is the Drowned's: a fall after it names it.
    run.hero.cause = { way: 'drowned', source: e.id, tick: run.tick };
  }
}

/** The wall of water as it passes: crabs on its way land on their backs, the Drowned go home under the sea. */
export function wave(run, tide, events) {
  const at = front(tide);
  if (at === null) return;
  for (const e of run.enemies) {
    if (Math.abs(e.z - at) > .6 || e.hp <= 0) continue;
    if (e.type === 'crab' && !(e.flipped > run.tick)) {
      e.flipped = run.tick + run.tuning.crab.flipped;
      events.push({ type: 'flip', id: e.id, x: e.x, z: e.z });
    } else if (e.type === 'drowned') {
      e.hp = 0;
      e.swept = true;
      events.push({ type: 'swept', id: e.id, x: e.x, z: e.z });
    }
  }
  run.enemies = run.enemies.filter(e => !e.swept);
}
