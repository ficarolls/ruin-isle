// The one door for hurt on the isle: blows, fire, falls and blasts all come through `harm`, for the hero and for foes.
// A harm carries its way (`blow`, `fire`, `fall`, `blast`, `shove`) and its source; the first cause wins, so a hero shoved
// off a cliff by a raider falls by the raider. The cause is forgotten after a while on firm ground.
import { damage, facingToward, position } from './enemies.js';
import { groundOf } from './levels/ground.js';
import { levelOf } from './levels/index.js';
import { dropPresses } from './script.js';
import { hurtGuardian } from './guardian.js';

/** The weights of a foe's blow and what each does to the hero: how far it throws, how long it holds him. */
const WEIGHTS = ['light', 'medium', 'heavy', 'crush'];

/** Whether the hero can be hurt now: not while protected by a roll, a lunge, a finish, a fall or the story. */
export function guarded(run) {
  const { hero, tuning } = run, move = hero.state === 'strike' ? hero.move : null;
  if (hero.immune || ['held', 'fallen', 'down'].includes(hero.state) || run.status !== 'play') return true;
  if (hero.state === 'dash' && (!hero.roll || hero.stateTick < tuning.dash.guard)) return true;
  if (move?.motion === 'lunge' && hero.strikePhase === 'active') return true;
  return move?.name === 'finish';
}

/** Keeps the first cause of a harm on a body until it has stood on firm ground for `tavi.forget` ticks. */
function blame(run, body, way, source) {
  if (body.cause) return body.cause;
  body.cause = { way, source: source ?? null, tick: run.tick };
  body.firm = 0;
  return body.cause;
}

/**
 * Hurts `target`: the hero (`run.hero`) or a foe. `hit` = { amount, way, source, id, x, z, y, weight, forced, cast,
 * fire, by }: amount in hearts for the hero, in hit points for a foe; x, z where it comes from; weight one of WEIGHTS
 * (a blow of a foe); by: 'hero' when the hero made it (a felled column, a fire he lit). Returns whether it took.
 */
export function harm(run, target, hit, events = []) {
  if (target === run.hero) return harmHero(run, hit, events);
  if (target.guardian) return hurtGuardian(run, target, hit, events);
  if (!target.hp) return false;
  let amount = hit.amount;
  // Stonebreaker: what the hero felled weighs twice as much.
  if (hit.by === 'hero' && hit.way === 'fall' && run.cards.includes('stonebreaker')) amount *= run.tuning.cards.stonebreaker;
  blame(run, target, hit.way, hit.source);
  // A thing that dies in a step still lands the blow it began and that lands in this very step.
  const landing = run.marks.filter(m => m.enemyId === target.id && !m.done && m.due === run.tick), impact = target.impact;
  const dealt = damage(run, target, amount, events, hit.fire ? { fire: true } : undefined);
  if (!target.hp) {
    target.diedBy = target.cause;
    if (landing.length) {
      run.marks.push(...landing.filter(m => !run.marks.includes(m)));
      target.impact = impact;
    }
  }
  return dealt > 0 || amount === 0;
}

function harmHero(run, hit, events) {
  const { hero, tuning } = run, { rules } = levelOf(run);
  if (!hit.forced && guarded(run)) return false;
  const from = hit.x !== undefined ? hit : hero;
  const push = facingToward(from, hero);
  const ward = rules.hearts && run.cards.includes('ward') && hero.ward <= run.tick && hit.way === 'blow';
  if (!ward && levelOf(run).intercept?.(run, hit, events)) return false;
  hero.immune = tuning.hero.immune;
  hero.haste = 0;
  const ended = !hit.forced && hero.state === 'dash' && hero.roll;
  const cast = hit.cast;
  if (ward) {
    hero.ward = run.tick + tuning.cards.wardGap;
    events.push({ type: 'ward', ...position(hero), ...push, by: hit.source, cast });
  } else {
    const cause = blame(run, hero, hit.way, hit.source);
    if (rules.hearts) hero.hearts = Math.max(0, hero.hearts - (hit.amount ?? 1));
    run.stats.hitsTaken++;
    run.lastHit = { type: hit.source, move: hit.move ?? hit.source, way: cause.way };
    events.push({ type: 'hurt', ...position(hero), ...push, by: hit.source, way: hit.way, cast, amount: rules.hearts ? hit.amount ?? 1 : 0, ...(hit.weight ? { harm: hit.weight } : {}) });
  }
  if (ended) {
    hero.ramp = 0;
    dropPresses(run);
    Object.assign(hero, { state: 'move', stateTick: 0 });
  }
  const weight = WEIGHTS.includes(hit.weight) && !ward ? tuning.harm[hit.weight] : null;
  if (weight) {
    hero.still = run.tick + (weight.down ?? weight.still);
    if (weight.down) {
      hero.floored = run.tick + weight.down;
      dropPresses(run);
      if (hero.state === 'strike' || hero.state === 'dash') Object.assign(hero, { state: 'move', stateTick: 0 });
    }
  }
  // A blow throws the hero, also over an edge: there he falls, and the fall keeps the blow as its cause.
  const throws = weight ? weight.push : hit.way === 'blow' ? rules.push : 0;
  if (throws && !hit.forced) {
    groundOf(run).slide(hero, push.fx * throws, push.fz * throws, tuning.hero.radius, run.gates, run.solids);
    hero.shoved = run.tick;
  }
  return true;
}

/**
 * The harm phase of the isle's step: a hero with no hearts left goes down by the first cause, and a cause is forgotten
 * after a while on firm ground. Whatever died in this step has landed what it began before this.
 */
export function settleHarm(run, events) {
  const { hero, tuning } = run;
  // Death first: a cause that runs out on this very tick still names it.
  if (run.status === 'play' && levelOf(run).rules.hearts && hero.hearts <= 0 && hero.state !== 'down') {
    const way = hero.cause?.way ?? 'blow', by = hero.cause?.source ?? null;
    Object.assign(hero, { state: 'down', stateTick: 0, haste: 0 });
    run.status = 'down';
    run.downTick = 0;
    run.freeze = 0;
    run.stats.deaths++;
    events.push({ type: 'down', way, by });
  }
  for (const body of [hero, ...run.enemies]) {
    if (!body.cause) continue;
    const firm = !body.air && !body.falling && body.state !== 'fallen';
    body.firm = firm ? (body.firm ?? 0) + 1 : 0;
    if (body.firm >= tuning.tavi.forget) body.cause = null;
  }
}
