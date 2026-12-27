// The forest's two foes (world.md "Враги"), crowd shades with a way of their own (enemies.js `ownWay`):
//  - the thornling, a ball of thorns: it rolls at the hero along a line (white: a counter sends it rolling back into
//    its own, each of them hit once), and close by it shoots its needles all round (violet: only a roll gets out);
//  - the pretender, a tree with a face in its bark: it stands as a tree and walks only while the hero does not look at
//    it; close enough, it drops the pretence and strikes with two branches crosswise (white) or roots all round
//    (violet, low: a jump). While it pretends it is a tree to the blade too: four blows fell it.
// Rules only; their tuning is in src/tuning.js (`thornling`, `pretender`).
import { clearRay, distance, facingToward, ownWay, position } from '../../../enemies.js';
import { harm } from '../../../harm.js';
import { groundOf } from '../../ground.js';

/** How a thornling sent back by a counter rolls: speed in m/s, how far, the hurt to each foe it meets. */
export const ROLLBACK = { speed: 9, far: 9, hurt: 20, lie: 60 };
/** The pretender: how wide the hero's look is, how far it sees, how near it comes before it drops the pretence. */
export const PRETEND = { look: 60, sight: 32, near: 2.6, speed: 3.2, chops: 4 };

/** Whether the hero looks at `e`: within PRETEND.look degrees of where his body faces, near enough, nothing between. */
export function seen(run, e) {
  const { hero } = run, gap = distance(hero, e);
  if (gap > PRETEND.sight) return false;
  if (gap < 1e-6) return true;
  const dot = ((e.x - hero.x) * hero.fx + (e.z - hero.z) * hero.fz) / gap;
  return dot >= Math.cos(PRETEND.look * Math.PI / 180) && clearRay(run, hero, e, [`foe-${e.id}`]);
}

/** A thornling's tick: rolling back after a counter, through its own. */
function thornling(run, e, events) {
  const back = e.rollBack;
  if (!back) return false;
  // Killed while it rolled: it lies dead, it does not get up to flinch.
  if (e.state === 'dead' || !e.hp) { delete e.rollBack; return false; }
  if (run.tick >= back.until) {
    delete e.rollBack;
    Object.assign(e, { state: 'flinch', stateTick: 0, stateTicks: ROLLBACK.lie });
    return true;
  }
  const step = ROLLBACK.speed / 60, before = position(e);
  const walls = run.solids.filter(c => c.name !== `foe-${e.id}`);
  groundOf(run).slide(e, back.fx * step, back.fz * step, e.radius, run.gates, walls);
  // Into the V between two trunks a slide leaves it a hair inside one (as moveEnemy, settled a millimetre wide).
  groundOf(run).settle(e, e.radius + .001, run.gates, walls);
  for (const other of run.enemies) {
    if (other === e || other.guardian || !other.hp || back.hit.includes(other.id) || distance(other, e) > other.radius + e.radius + .1) continue;
    back.hit.push(other.id);
    harm(run, other, { amount: ROLLBACK.hurt, way: 'blow', source: 'thornling', by: 'hero', x: e.x, z: e.z }, events);
    events.push({ type: 'rollHit', id: e.id, hit: other.id, x: other.x, z: other.z });
  }
  // Stopped by a trunk or an edge: it lies there.
  if (Math.hypot(e.x - before.x, e.z - before.z) < step * .5) back.until = run.tick;
  return true;
}

/** A pretender's tick while it pretends: still while seen, closing in while not, the pretence dropped when near. */
function pretender(run, e, events) {
  if (!e.pretends) return false;
  if (!['move', 'sleep'].includes(e.state)) return false;
  const gap = distance(e, run.hero);
  if (gap <= PRETEND.near) {
    e.pretends = false;
    Object.assign(e, facingToward(e, run.hero));
    events.push({ type: 'reveal', id: e.id, enemyType: e.type, ...position(e) });
    return false;
  }
  if (e.state === 'sleep' || seen(run, e)) return true;
  const way = facingToward(e, run.hero), step = PRETEND.speed / 60;
  groundOf(run).slide(e, way.fx * step, way.fz * step, e.radius, run.gates, run.solids);
  Object.assign(e, way);
  return true;
}

/** While it pretends, a blow is a chop: four of them fell it, whatever the blade. */
function pretenderHurt(run, e, amount) {
  return e.pretends ? Math.max(amount, e.maxHp / PRETEND.chops + 1e-6) : amount;
}

ownWay('thornling', { step: thornling });
ownWay('pretender', { step: pretender, hurt: pretenderHurt });

/** Sends a thornling a counter answered rolling back, away from the hero, into its own. */
export function rollBack(run, e, events) {
  const way = facingToward(run.hero, e);
  e.rollBack = { fx: way.fx, fz: way.fz, until: run.tick + Math.round(ROLLBACK.far / ROLLBACK.speed * 60), hit: [] };
  events.push({ type: 'rollBack', id: e.id, ...position(e) });
}
