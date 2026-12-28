import { addEnemy, damage, distance, position, release } from '../../enemies.js';
import { take, POWERS, greatMoment } from '../../arsenal.js';
import { specOf } from '../../shadow.js';
import { changeStep, dropPresses } from '../../script.js';
import { BRAZIERS, BRIDGE, COURT, POSTS, STAIR, ground, solids, SQUARE, SPOTS, GUARDIAN, start } from './land.js';
import { followPupil, sacrifice, SACRIFICE } from './pupil.js';
import { FILM_PLACE, TAKINGS, filmLong, stage } from './takings.js';
import * as colossus from '../../colossus.js';

// The Last Keeper's night: the bridge, the crowd on the square, the guardian, the King, the fall into the sea.
const steps = ['bridge', 'horde', 'colossus', 'king', 'fall'];
export { POWERS };
const pose = (enemy, state, ticks) => Object.assign(enemy, { state, stateTick: 0, stateTicks: ticks });
/** The King's word for each fire he takes, in the order he takes them (POWERS). */
const FIRE_LINES = ['hammer', 'spear', 'yourdawn', 'flame'];

/** A spoken line of src/app/lines.js, by name; the rules only send it. */
const say = (run, events, line) => events.push({ type: 'say', line });

/** Every field of the story, full for any step a run may begin at: the parts of the prologue share it. */
function fresh(step) {
  const spent = step === 'fall';
  return {
    wave: 0, waveAt: null, waveEnd: null,
    // The Keeper's four powers, the charge of the Dawn (0 to 1), the four pillars of light (0 to 1 each).
    powers: Object.fromEntries(POWERS.map(name => [name, !spent])),
    charge: 0, pillars: POWERS.map(() => spent ? 0 : 1),
    // The Keeper's sword burns until the King breaks it.
    sword: spent ? 'broken' : 'burning', end: spent ? 'lost' : null,
    guardian: { awake: ['colossus', 'king', 'fall'].includes(step), wakeSpoken: false, kneelAt: null, facing: null, shed: false, armLost: false,
      x: GUARDIAN.x, z: GUARDIAN.z, arm: null, holes: [], caught: null, catches: 0, rim: 0, defeated: false,
      parts: colossus.newParts(), limp: false, limpLeg: null, coreOpen: false, armSide: null, collapse: null },
    lossAt: null, wakeAt: null, stance: null, takeAt: null, taking: null, takeIndex: -1, staged: false, pressed: false, filmed: 0, before: null, stillAt: null,
    // His life in the fight, 0 to 1 (tuning.vigil.life): the bar under the four fires.
    life: 1,
    // The duel ran out of its time: the King's last blow came from the deadline (metrics: fight_end late).
    late: false,
    // Where the King's duel is fought: `side`, 'court' or 'square', from his entrance; `arena` the same once the Keeper
    // stands in it, and a wall of his fire closes the stair from there on.
    arena: null, side: null, inAt: null, warned: false,
    // Tavi, the Keeper's pupil: plain data the picture follows; never solid, never a foe (src/levels/vigil/pupil.js).
    // He stands a step ahead and to the Keeper's left from the first picture (the loading poster is that picture).
    pupil: { ...start(step), x: start(step).x - 1.6, z: start(step).z - 1.1, y: 0, pose: spent ? 'fall' : 'idle', since: 0, cloak: spent, shard: spent, said: '' }
  };
}

/** Spots on three rings inside the balustrade, spread round the square; the ones close to the hero are left out. */
function spots(run, count) {
  const { hero, tuning } = run, out = [];
  for (const [ring, r] of [[0, SQUARE.r - 2], [1, SQUARE.r - 4.2], [2, SQUARE.r - 6.6]]) for (let i = 0; i < 12; i++) {
    const angle = (i + ring * .5) / 12 * Math.PI * 2 + run.story.wave * .37;
    const point = { x: Math.round((SQUARE.x + Math.sin(angle) * r) * 1000) / 1000,
      z: Math.round((SQUARE.z + Math.cos(angle) * r) * 1000) / 1000 };
    if (out.length < count && distance(point, hero) >= tuning.vigil.spawnGap) out.push(point);
  }
  return out;
}

function startWave(run, index, events, standing = 0) {
  const { story, tuning } = run, size = tuning.vigil.waves[index - 1], count = Math.max(0, size.husk - standing) + size.soldier;
  Object.assign(story, { wave: index, waveAt: null, waveEnd: run.tick + tuning.vigil.wave });
  // The Dawn is full for the last wave, whatever the shades took before.
  if (index === tuning.vigil.waves.length) story.charge = 1;
  // Soldiers stand apart on the outer ring, so they come at the hero from different sides.
  const points = spots(run, count), outer = Math.min(points.length, 12);
  const soldiers = new Set(Array.from({ length: size.soldier }, (_, i) => Math.floor((i + .25) * outer / size.soldier)));
  points.forEach((point, i) => addEnemy(run, soldiers.has(i) ? 'soldier' : 'husk', point, 'spawn', events));
  events.push({ type: 'horde', index, count });
  // The second wave: the Keeper is not afraid. The last: the Dawn is full. (The first shades' line is on the bridge.)
  if (index > 1) say(run, events, index === 2 ? 'more' : 'dawn');
}

const crowd = run => run.enemies.filter(e => run.tuning[e.type].crowd);

/** The statues' bowls flare when a wave has lived its time: the fire burns every shade still standing. */
function flare(run, events) {
  events.push({ type: 'flare', index: run.story.wave });
  for (const e of crowd(run)) if (e.hp) damage(run, e, e.hp, events, { fire: true, flare: true });
}

/** The first shades of the night come up the bridge ahead of the Keeper, a few, while Tavi tells what the King wants. */
function firstShades(run, events) {
  const { count, z } = run.tuning.vigil.first;
  // keeper-weapons: in one file up the bridge, right of the middle (Tavi walks on the left), the line a spear throw
  // goes through (the first minute's spear hint).
  for (let i = 0; i < count; i++) addEnemy(run, 'husk', { x: 1.1 + (i % 2 ? .3 : -.3), z: z - i * 1.7 }, 'spawn', events);
  say(run, events, 'shades');
}

function horde(run, events) {
  const { story, tuning } = run, spec = tuning.vigil;
  if (story.waveAt === null) {
    const standing = crowd(run).some(e => e.hp);
    if (standing && run.tick >= story.waveEnd) flare(run, events);
    else if (!standing) events.push({ type: 'waveClear', index: story.wave });
    else return;
    story.waveAt = run.tick + spec.pause;
    story.waveEnd = null;
    return;
  }
  if (run.tick < story.waveAt) return;
  if (story.wave < spec.waves.length) startWave(run, story.wave + 1, events);
  else {
    changeStep(run, 'colossus', events);
    wakeGuardian(run, events);
  }
}

function wakeGuardian(run, events) {
  const enemy = addEnemy(run, 'colossus', GUARDIAN, 'wake', events);
  Object.assign(enemy, { rooted: true, fx: Math.sin(GUARDIAN.yaw), fz: Math.cos(GUARDIAN.yaw) });
  run.story.guardian.awake = true;
  run.story.life = 1;
  events.push({ type: 'rise', id: enemy.id, enemyType: enemy.type, ...position(enemy) });
}

function wakeKing(run, events) {
  const spec = specOf(run), home = { x: SPOTS.door.x, z: SPOTS.door.z + 3 };
  // Its feet must clear the edge when the waking body becomes solid.
  const at = { x: SPOTS.door.x, z: SPOTS.door.z + spec.radius + .15 };
  addEnemy(run, 'shadow', at, 'wake', events, { leashed: true, home });
}

/** Takes back the blow in flight, with the glint it may have given this very tick. */
function cancel(run, enemy, events) {
  release(run, enemy);
  if (enemy.type === 'colossus') colossus.cancelBlocks(run, enemy, events);
  for (let i = events.length - 1; i >= 0; i--) if (events[i].type === 'glint' && events[i].id === enemy.id) events.splice(i, 1);
  Object.assign(enemy, { request: null, next: null });
  if (enemy.type === 'shadow') Object.assign(enemy, { from: null, to: null, airy: false, chained: false, think: 0 });
}

function holdKeeper(run) {
  run.hero.still = run.hero.locked = run.tick + 2;
  dropPresses(run);
  run.buffer.power = false;
}

function finishGuardian(run, enemy, events, auto) {
  cancel(run, enemy, events);
  // A Keeper falling off the stub as the finish comes stands back on safe stone first: the scene shows him.
  const { hero } = run;
  if (hero.state === 'fallen' || ground.hole(hero.x, hero.z, run) || hero.y < ground.height(hero.x, hero.z) - .5) {
    const { x, z } = hero.safe ?? { x: 0, z: BRIDGE.foot - 2 }, y = ground.height(x, z);
    Object.assign(hero, { x, z, px: x, pz: z, y, py: y, air: 0, vx: 0, vy: 0, vz: 0, state: 'move', stateTick: 0 });
  }
  if (distance(hero, enemy) < enemy.radius + run.tuning.hero.radius) {
    const safe = colossus.safeKeeper(run, enemy, hero);
    Object.assign(hero, safe, { px: safe.x, pz: safe.z });
  }
  pose(enemy, 'finish', run.tuning.colossus.finish);
  run.story.guardian.from = { ...position(run.hero), y: run.hero.y };
  // He falls to one side (colossus.deathPlan): the Keeper lands before him on that side, clear of his length, and
  // ends beside the head.
  const plan = colossus.deathPlan(run, enemy, run.story.guardian.deathSide ?? null);
  run.story.guardian.collapse = { at: run.tick, detached: [], side: plan.side, head: plan.head };
  colossus.remember(run, enemy);
  run.story.guardian.landing = plan.landing;
  run.story.guardian.keeperEnd = plan.keeper;
  run.story.guardian.keeperVia = plan.via;
  holdKeeper(run);
  run.freeze = 0;
  events.push({ type: 'finish', id: enemy.id, enemyType: enemy.type, ...position(enemy), ...(auto ? { auto: true } : {}) });
}

function caughtGuardian(run, enemy, events) {
  const { hero, story, tuning } = run, guardian = story.guardian;
  cancel(run, enemy, events);
  const path = colossus.catchPath(run, enemy), { x, z } = path.keeper, y = ground.height(x, z);
  guardian.caught = { ...path, at: run.tick };
  guardian.catches++;
  Object.assign(hero, { x, z, y, px: x, pz: z, py: y, vx: 0, vz: 0, vy: 0, air: 0, leap: false, airDash: false,
    state: 'move', stateTick: 0, ramp: 0, haste: 0, floored: run.tick, still: run.tick, safe: { x, z } });
  pose(enemy, 'caught', tuning.colossus.caught);
  hero.spared = run.tick + tuning.colossus.caught + 1;
  holdKeeper(run);
  run.freeze = 0;
  events.push({ type: 'caught', id: enemy.id, enemyType: enemy.type, ...position(enemy) });
  if (guardian.catches === 1) say(run, events, 'getup');
}

function guardianFight(run, events) {
  const enemy = run.enemies.find(e => e.type === 'colossus'), spec = run.tuning.colossus, guardian = run.story.guardian;
  if (!enemy) return;
  if (enemy.state === 'wake' && !guardian.wakeSpoken) {
    guardian.wakeSpoken = true;
    say(run, events, 'moving');
  }
  colossus.remember(run, enemy);
  // Both at the rim of the square for a while: he walks to the middle to make room. Not for a Keeper off the square
  // (the stair's foot, the bridge's end): he does not follow, and the walk would only leave him blowless (colossus.offSquare).
  if (enemy.state !== 'wake' && distance(run.hero, SQUARE) >= SQUARE.r - 3 && !colossus.offSquare(run) &&
      distance(enemy, SQUARE) >= SQUARE.r - 3 - enemy.radius && distance(run.hero, enemy) <= 8.5) {
    guardian.rim = (guardian.rim ?? 0) + 1;
    if (guardian.rim >= 300 && enemy.middle == null) {
      enemy.middle = Math.max(0, distance(enemy, SQUARE) - 6);
      enemy.middleStarted = false;
      guardian.rim = 0;
    }
  } else guardian.rim = 0;
  if (enemy.state === 'finish') {
    holdKeeper(run);
    colossus.collapse(run, enemy, events);
    // Beside the calm head, after the dust: the Keeper's farewell.
    if (enemy.stateTick === colossus.END.rest) say(run, events, 'rest');
    // The rules' Keeper goes where the picture draws him (colossus.keeperPath), so the eye that follows him after the
    // scene is already on him and he never stands in the stone.
    // (from his blow on: before it he may still be coming down from a jump, and lands as ever)
    // (and only where his whole body is on the walk: one who struck from against a wall stays until his line leaves it)
    const path = enemy.stateTick >= 60 ? colossus.keeperPath(guardian, enemy.stateTick) : null;
    if (path && ground.walk(path.x, path.z, run) <= -run.tuning.hero.radius) {
      const { x, z } = path, y = ground.height(x, z);
      Object.assign(run.hero, { x, z, px: x, pz: z, y, py: y, vx: 0, vy: 0, vz: 0, air: 0, safe: { x, z } });
    }
    if (enemy.stateTick < spec.finish) return;
    enemy.hp = 0;
    run.story.life = 1;
    const { x, z } = guardian.keeperEnd ?? guardian.landing;
    Object.assign(run.hero, { x, z, px: x, pz: z, y: ground.height(x, z), py: ground.height(x, z), air: 0, vx: 0, vy: 0, vz: 0, safe: { x, z } });
    pose(enemy, 'dead', run.tuning.enemy.corpse);
    events.push({ type: 'felled', id: enemy.id, enemyType: enemy.type, ...position(enemy) });
    run.hero.still = run.hero.locked = run.tick;
    changeStep(run, 'king', events);
    wakeKing(run, events);
    return;
  }
  const hit = events.some(e => e.type === 'hit' && e.id === enemy.id);
  if (guardian.kneelAt !== null) {
    if (hit || run.tick - guardian.kneelAt >= spec.kneel) finishGuardian(run, enemy, events, !hit);
    return;
  }
  colossus.phases(run, enemy, events);
  if (enemy.hp <= 1 || run.stepTick >= spec.deadline) {
    cancel(run, enemy, events);
    guardian.defeated = enemy.hp <= 1;
    guardian.caught = null;
    run.hero.spared = run.tick;
    run.hero.still = run.hero.locked = run.tick;
    if (enemy.rooted) colossus.wake(run, enemy, events);
    enemy.hp = 1;
    guardian.kneelAt = run.tick;
    pose(enemy, 'kneel', spec.kneel);
    // The side he will fall to is fixed as he kneels: the kneel is the first picture of that side's death clip.
    guardian.deathSide = colossus.deathPlan(run, enemy).side;
    events.push({ type: 'kneel', id: enemy.id, enemyType: enemy.type, ...position(enemy) });
    colossus.remember(run, enemy);
    return;
  }
  if (enemy.state === 'caught') {
    holdKeeper(run);
    colossus.caughtTravel(run, enemy);
    colossus.remember(run, enemy);
    // Tick 96 starts the push that throws the fist off (the caught pose in view/colossus.js).
    if (enemy.stateTick === 96 && guardian.catches <= 2) say(run, events, 'notyet');
    if (enemy.stateTick < spec.caught) return;
    guardian.caught = null;
    run.hero.spared = run.tick;
    run.story.life = .5;
    // Each catch restores less of the ruined stone than the last. Broken plates never return.
    const heal = Math.max(0, spec.catchHeal - (guardian.catches - 1) * spec.catchHealLoss);
    enemy.hp = Math.min(enemy.maxHp, enemy.hp + enemy.maxHp * heal);
    run.hero.still = run.hero.locked = run.tick;
    pose(enemy, 'move', 0);
    enemy.avoidUntil = run.tick + 61;
    events.push({ type: 'rise', id: enemy.id, enemyType: enemy.type, ...position(enemy), caught: true });
  } else if (enemy.state !== 'downed' && enemy.state !== 'rising' && run.story.life <= 0) caughtGuardian(run, enemy, events);
}

// The duel reports its special moments as events. Several can happen on one tick;
// greatMoment owns the cooldown and will stop the world only once.
const guardianMomentTypes = new Set(['blockReturn', 'stagger', 'partBroken', 'downed', 'coreStrike']);
export function guardianMoments(run, events, moment = greatMoment) {
  for (const event of events) if (event.enemyType === 'colossus' && guardianMomentTypes.has(event.type)) moment(run);
}

function endKing(run, enemy, end, at, events) {
  cancel(run, enemy, events);
  const { story, hero } = run;
  story.end = end;
  breakSword(run, at, events);
  POWERS.forEach((name, index) => take(run, name, index, events));
  story.pillars.fill(0);
  run.pace = 1;
  run.freeze = 0;
  Object.assign(hero, { state: 'held', stateTick: 0, haste: 0 });
  dropPresses(run);
  run.buffer.power = false;
  pose(enemy, end === 'won' ? 'dying' : 'recover', run.tuning.vigil.passage + 1);
  if (end === 'won') events.push({ type: 'slain', id: enemy.id, ...position(enemy) });
  changeStep(run, 'fall', events);
  sacrifice.begin(run);
}

// The hammer's near catch (closeCatch in the view: within this, on his floor).
const NEAR_CATCH = 2.05;

function losePower(run, enemy, index, events) {
  const { story } = run, spec = specOf(run);
  take(run, POWERS[index], index, events);
  story.lossAt = run.tick;
  // A taking that is a film (takings.js) names its fire in the film; the others at once.
  const film = TAKINGS[POWERS[index]];
  if (!film) say(run, events, FIRE_LINES[index]);
  // The row of fires shows the loss: no blow lands on the Keeper meanwhile (the fourth's still second included). A film
  // holds both itself; its spare begins at its end, so no ward light runs on him in the film.
  if (!film) run.hero.immune = Math.max(run.hero.immune, spec.spare);
  if (index === POWERS.length - 1 && !film) { lastFire(run, enemy, spec, events); return; }
  if (!film) {
    // The King lets go and waits as long as the row shows: one wait, a recover if he swung, else a pause to think.
    const swinging = enemy.state === 'tell' || enemy.state === 'strike';
    cancel(run, enemy, events);
    if (swinging) pose(enemy, 'recover', spec.spare);
    else enemy.think = spec.spare;
    events.push({ type: 'spare', id: enemy.id });
    return;
  }
  // The film: the King holds the 'catch' state for its length; which film it is, and since when, the story keeps.
  cancel(run, enemy, events);
  pose(enemy, 'catch', filmLong(run, POWERS[index]));
  // The flame's film is the sword's: it is in his hand (a guard for lab shortcuts; in a run it is all he still owns).
  if (POWERS[index] === 'fire' && 'weapon' in run.hero) run.hero.weapon = 'sword';
  Object.assign(story, { takeAt: run.tick, taking: POWERS[index], takeIndex: index, pressed: true, before: null });
  // Every film is shot in its arena's one place (takings.js FILM_PLACE): the King there, the Keeper on the side the films
  // were built for, at the film's own distance (a hammer caught beside the King stays beside him: the near catch); both
  // go back where they stood at its end.
  const place = FILM_PLACE[story.arena], hero = run.hero;
  if (place) {
    story.before = { x: hero.x, z: hero.z, kx: enemy.x, kz: enemy.z };
    const near = POWERS[index] === 'hammer' && Math.hypot(hero.x - enemy.x, hero.z - enemy.z) <= NEAR_CATCH && Math.abs(hero.y - ground.height(enemy.x, enemy.z)) < .35;
    const apart = near ? 1.9 : film.gap;
    Object.assign(enemy, { x: place.x, z: place.z, px: place.x, pz: place.z, fx: place.dx, fz: place.dz });
    const x = place.x + place.dx * apart, z = place.z + place.dz * apart;
    Object.assign(hero, { x, z, px: x, pz: z, vx: 0, vz: 0, fx: -place.dx, fz: -place.dz });
  }
  holdKeeper(run);
  events.push({ type: 'catch', id: enemy.id, power: POWERS[index], ...position(enemy) });
}

/** Every fire eaten: he rages harder (shorter wind-ups), if he raged already, and stands still a breath. */
function lastFire(run, enemy, spec, events) {
  if (enemy.phase > 1) enemy.phase = 3;
  cancel(run, enemy, events);
  pose(enemy, 'still', spec.still);
  // His stillness has its own clock: the loss's (lossAt) stays, rewritten here it showed the fire's ribbon again and
  // turned the eye to the dead pillar a second time, mid-fight.
  run.story.stillAt = run.tick;
  holdKeeper(run);
  run.hero.hover = run.tick + 2;
  events.push({ type: 'still', id: enemy.id });
}

/** The sword breaks (the flame's film, or the end of the duel): once in a run, its stump keeps one ember. */
function breakSword(run, at, events, film = false) {
  if (run.story.sword === 'broken') return;
  run.story.sword = 'broken';
  events.push({ type: 'broken', film, ...position(at) });
}

/**
 * Where a film may put the Keeper: clear of the bowls and the door's posts, with whole stone under his feet (the bridge may be gone just past
 * the stub), inside the King's arena (never on the stair behind the fire that closes it).
 */
const staging = run => ({ walk: ground.walk, height: ground.height,
  clear: (x, z) => BRAZIERS.every(b => Math.hypot(x - b.x, z - b.z) > b.r + 1.2) && POSTS.every(p => Math.hypot(x - p.x, z - p.z) > p.r + 1)
    && [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7]].every(([dx, dz]) => !ground.hole(x + dx, z + dz, run))
    && (run.story.arena === 'court' ? z <= COURT.south - 1.2 : run.story.arena === 'square' ? Math.hypot(x - SQUARE.x, z - SQUARE.z) <= SQUARE.r - 1.5 : true) });

/** One tick of a taking's film: beats by the story's `taking`, ticks from its loss. */
function takingStep(run, enemy, events, spec) {
  const { story } = run, beats = TAKINGS[story.taking], index = story.takeIndex;
  story.filmed = (story.filmed ?? 0) + 1;
  let t = run.tick - story.takeAt;
  // From the second taking on, a fresh press after a second jumps to the cut back (the line is said if not yet).
  const down = Object.values(run.buttons).some(Boolean);
  if (index > 0 && down && !story.pressed && t > 60 && t < beats.out - 1) {
    // (On the line's own tick it is not said yet: the beats below come after this.)
    if (t <= beats.line) say(run, events, FIRE_LINES[index]);
    // Skipped, the film leaves what it would have left: the sword broken (once: breakSword keeps it so).
    if (story.taking === 'fire') breakSword(run, run.hero, events, true);
    story.takeAt = story.lossAt = run.tick - (beats.out - 1);
    enemy.stateTick = beats.out - 1;
    t = beats.out - 1;
  }
  story.pressed = down;
  if (story.taking === 'hammer') {
    if (t === beats.caught) events.push({ type: 'grip', id: enemy.id, ...position(enemy) });
    if (t === beats.burst) events.push({ type: 'burst', id: enemy.id, index, ...position(enemy) });
  } else if (story.taking === 'spear') {
    if (t === beats.stick) events.push({ type: 'pierce', id: enemy.id, ...position(enemy) });
    if (t === beats.snap) events.push({ type: 'snap', id: enemy.id, index, ...position(enemy) });
  } else if (story.taking === 'dawn') {
    // The Keeper casts it (the Dawn's own burst from his hand), it strikes the King, then the ribs open and eat it.
    if (t === beats.fly) {
      const h = run.hero, dx = enemy.x - h.x, dz = enemy.z - h.z, d = Math.hypot(dx, dz) || 1;
      events.push({ type: 'cast', x: h.x, z: h.z, fx: dx / d, fz: dz / d });
    }
    if (t === beats.hope) events.push({ type: 'dawnHit', id: enemy.id, ...position(enemy) });
    if (t === beats.open) events.push({ type: 'ribs', id: enemy.id, ...position(enemy) });
    if (t === beats.shut) events.push({ type: 'eaten', id: enemy.id, index, ...position(enemy) });
  } else if (story.taking === 'fire') {
    if (t === beats.catch) events.push({ type: 'grip', id: enemy.id, ...position(enemy) });
    if (t === beats.river) events.push({ type: 'river', id: enemy.id, ...position(enemy) });
    if (t === beats.snap) breakSword(run, run.hero, events, true);
  }
  // At the cut to the King close both stand in the staging: the Keeper some metres off, unseen as he moves.
  if (t === beats.stage) {
    const hero = run.hero, spot = stage(enemy, hero, beats.gap, staging(run));
    if (spot) Object.assign(hero, { x: spot.x, z: spot.z, px: spot.x, pz: spot.z, vx: 0, vz: 0, fx: (enemy.x - spot.x) / beats.gap, fz: (enemy.z - spot.z) / beats.gap });
    story.staged = !!spot;
  }
  if (t === beats.line) say(run, events, FIRE_LINES[index]);
  if (t === beats.out) events.push({ type: 'unveil', index });
  // Its last tick (the catch then ends by itself, before the next update): both stand off a breath; he waits as long
  // as the Keeper is spared, and only then chooses his next blow.
  const long = filmLong(run, story.taking);
  // Its last tick gives the fight back where it was: both stand where they stood before the film's place.
  if (t === long - 1 && story.before) {
    const hero = run.hero, was = story.before;
    Object.assign(enemy, { x: was.kx, z: was.kz, px: was.kx, pz: was.kz });
    Object.assign(hero, { x: was.x, z: was.z, px: was.x, pz: was.z, vx: 0, vz: 0 });
    // After the flame's film the fight is the King's stillness and then his blows on a Keeper who may have stood at the
    // stub's very end: he takes the stance spot the other films use (clear stone in the arena), not his old place.
    const spot = story.taking === 'fire' ? stage(enemy, hero, TAKINGS.spear.gap, staging(run)) : null;
    if (spot) Object.assign(hero, { x: spot.x, z: spot.z, px: spot.x, pz: spot.z });
    const dx = hero.x - enemy.x, dz = hero.z - enemy.z, d = Math.hypot(dx, dz) || 1;
    Object.assign(enemy, { fx: dx / d, fz: dz / d });
    // Put back at once: the play's eye takes its place there (src/camera.js settle reads this stamp).
    Object.assign(hero, { fx: -dx / d, fz: -dz / d, warp: run.tick });
    story.before = null;
  }
  if (t === long - 1 && index === POWERS.length - 1) { lastFire(run, enemy, spec, events); return; }
  if (t === long - 1) {
    Object.assign(enemy, { think: Math.max(enemy.think ?? 0, spec.spare), next: null });
    run.hero.immune = Math.max(run.hero.immune, spec.spare);
  }
}

/** Queues the King's last blow; `late` when his time ran out (metrics: fight_end late), kept from the moment it is queued. */
function finalBlow(run, enemy, events, late = false) {
  if (enemy.next === 'last' || enemy.move === 'last' && enemy.state === 'tell') return;
  run.story.late = late;
  cancel(run, enemy, events);
  enemy.next = 'last';
  pose(enemy, 'move', 0);
  events.push({ type: 'doom', id: enemy.id });
}

/** Ticks since the King's entrance: his 110 s run from there, not from the felling of the guardian. */
// The duel's clock: from his entrance (a King set awake by hand counts from the step), without the takings' films.
const fought = run => (run.story.wakeAt === null ? run.stepTick : run.tick - run.story.wakeAt) - (run.story.filmed ?? 0);

function kingFight(run, events) {
  const { story } = run, spec = specOf(run), enemy = run.enemies.find(e => e.type === 'shadow');
  if (!enemy) return;
  if (enemy.state === 'wake') {
    // He waits in the dark door until the Keeper stands on the court: the court was built for this duel. While the
    // Keeper climbs, a deep step sounds from the door. If he does not climb, the King comes himself after `come`: to
    // the court if the Keeper is on its half of the stair, else one leap onto the square. Never on the stair: he waits
    // in his arena until the Keeper steps into it, his clock running, and the fire closes the stair behind the Keeper.
    const hero = run.hero, onCourt = hero.z <= COURT.south - .6 && hero.y > COURT.y - 1.5, onSquare = hero.z > STAIR.from - .3;
    if (story.wakeAt === null) {
      if (!onCourt && run.stepTick < spec.come) {
        enemy.stateTick = 0;
        // A voice from the dark door as he climbs: once.
        if (!story.warned && hero.z < STAIR.from - 6) { story.warned = true; say(run, events, 'warming'); }
        if (!onSquare && run.stepTick % spec.stepEvery === 0) events.push({ type: 'stomp', x: SPOTS.door.x, z: SPOTS.door.z, foot: (run.stepTick / spec.stepEvery) % 2, deep: true });
        return;
      }
      story.side = onCourt || !onSquare && hero.z < (STAIR.from + STAIR.to) / 2 ? 'court' : 'square';
      if (story.side === 'square') {
        // The leap down: he lands on the square a few steps from the Keeper, between him and the stair.
        const dx = hero.x - SQUARE.x, dz = hero.z - SQUARE.z, d = Math.hypot(dx, dz) || 1;
        const r = Math.max(0, Math.min(SQUARE.r - 3, d - 6));
        const at = { x: SQUARE.x + dx / d * r, z: SQUARE.z + dz / d * r };
        Object.assign(enemy, { x: at.x, z: at.z, px: at.x, pz: at.z, home: { ...at } });
        events.push({ type: 'stomp', ...at, foot: 0, deep: true, landed: true });
      }
      story.wakeAt = run.tick;
      enemy.stateTick = 0;
      events.push({ type: 'door', ...SPOTS.door }, { type: 'rise', id: enemy.id, enemyType: enemy.type, ...position(enemy) });
      say(run, events, 'before');
    }
    // His last moments of rising: nothing chosen yet, and a wait as long as his stance (below), so no blow comes from it.
    if (story.arena && enemy.stateTick >= enemy.stateTicks - 2) Object.assign(enemy, { think: Math.max(enemy.think ?? 0, spec.stance + 2), next: null });
    if (!story.arena) {
      if (story.side === 'court' ? onCourt : onSquare) {
        // The fight begins: a second for the Keeper to stand, and his fires are eaten from here, not from the entrance.
        story.arena = story.side;
        story.inAt = run.tick;
        if (run.tick > story.wakeAt) enemy.think = 60;
      }
      // He rises in full, then stands in the last moment of his waking until the Keeper comes.
      else if (fought(run) < spec.deadline) {
        enemy.stateTick = Math.min(enemy.stateTick, enemy.stateTicks - 2);
        // From his arena he still eats the Keeper's fires, one at a time, each said: all four are gone before his time
        // is up, and only then the end comes.
        const next = POWERS.findIndex(name => story.powers[name]);
        if (next !== -1 && (story.lossAt === null ? fought(run) : run.tick - story.lossAt) >= spec.loss) {
          take(run, POWERS[next], next, events);
          story.lossAt = run.tick;
          say(run, events, FIRE_LINES[next]);
        }
        POWERS.forEach((name, i) => { if (!story.powers[name]) story.pillars[i] = Math.max(0, story.pillars[i] - 1 / spec.fade); });
        return;
      }
    }
  }
  // Risen, he takes his stance and stands a breath (.8 s) where he rose before he moves or strikes: now the fight begins.
  if (story.arena && !story.stance && enemy.state !== 'wake') story.stance = { x: enemy.px, z: enemy.pz, until: run.tick + spec.stance };
  if (story.stance && run.tick < story.stance.until && enemy.state === 'move') Object.assign(enemy, { x: story.stance.x, z: story.stance.z });
  const last = events.find(e => e.type === 'strike' && e.id === enemy.id && e.move === 'last');
  if (last) return endKing(run, enemy, 'lost', last, events);
  if (events.some(e => e.type === 'tell' && e.id === enemy.id && e.move === 'last')) run.pace = spec.last.pace;
  // His last blow is the story's: the Keeper stands held through its warning, the picture cuts to it.
  if (enemy.move === 'last' && enemy.state === 'tell') holdKeeper(run);

  for (const [i, name] of POWERS.entries()) {
    // The first pillar sinks after the catch shot.
    // The hammer's pillar dies as the film hands the eye back, turned to it.
    if (!story.powers[name] && !(i === story.takeIndex && run.tick - story.takeAt < TAKINGS[story.taking].out)) story.pillars[i] = Math.max(0, story.pillars[i] - 1 / spec.fade);
  }
  if (enemy.state === 'catch' || enemy.state === 'still') {
    const holding = enemy.state === 'catch' ? story.lossAt === null || run.tick - story.lossAt < filmLong(run, story.taking)
      : story.stillAt == null || run.tick - story.stillAt < spec.still;
    if (holding) {
      holdKeeper(run);
      // A taking's film (takings.js): its beats, the staging at its cut, the line, the row's return, the wait after.
      if (enemy.state === 'catch' && story.taking) takingStep(run, enemy, events, spec);
      // The still second holds him even in the air.
      if (enemy.state === 'still') run.hero.hover = run.tick + 2;
      return;
    }
    pose(enemy, 'move', 0);
  }
  const index = POWERS.findIndex(name => story.powers[name]);
  const hit = events.some(e => e.type === 'hit' && e.id === enemy.id);
  if (enemy.state === 'kneel' && hit) return endKing(run, enemy, 'won', enemy, events);
  // Four fires, four lives: an empty bar costs the next fire, and the bar is full again.
  const spent = story.life <= 0;
  if (index !== -1 && spent) {
    losePower(run, enemy, index, events);
    story.life = 1;
  }
  if (enemy.state === 'kneel') {
    // Past the deadline he kneels only a short while, so the duel still ends within its time.
    if (enemy.stateTick >= (fought(run) >= spec.deadline ? spec.lateKneel : spec.kneel)) {
      finalBlow(run, enemy, events, fought(run) >= spec.deadline);
    }
    return;
  }
  // With every fire gone an empty bar brings his last blow; so does his time.
  // (A fire just taken: the row shows it first, and the time's last blow waits until it is gone.)
  const sparing = story.lossAt !== null && run.tick - story.lossAt < spec.spare + (story.takeAt === story.lossAt ? filmLong(run, story.taking) : 0);
  if (fought(run) >= spec.deadline && !sparing || index === -1 && spent) {
    finalBlow(run, enemy, events, fought(run) >= spec.deadline && !(index === -1 && spent));
    return;
  }
  if (enemy.state === 'catch' || enemy.state === 'still' || enemy.move === 'last' && enemy.state === 'tell') return;
  const half = enemy.phase === 1 && enemy.hp <= enemy.maxHp / 2, down = enemy.phase > 1 && enemy.hp <= 1;
  if (!half && !down) return;
  cancel(run, enemy, events);
  if (half) {
    // Every fire eaten before his rage: he comes into it at its hardest at once.
    enemy.phase = POWERS.every(name => !story.powers[name]) ? 3 : 2;
    pose(enemy, 'roar', spec.roar);
    say(run, events, 'halfway');
    events.push({ type: 'roar', id: enemy.id, enemyType: enemy.type, ...position(enemy) });
  } else {
    pose(enemy, 'kneel', spec.kneel);
    events.push({ type: 'kneel', id: enemy.id, enemyType: enemy.type, ...position(enemy) });
  }
}

function setup(run, step, events) {
  run.story = fresh(step);
  if (step === 'horde') startWave(run, 1, events);
  if (step === 'colossus') wakeGuardian(run, events);
  if (step === 'king') wakeKing(run, events);
  // A run that starts at the end (a debug link, a lab) has the King over them too.
  if (step === 'fall') { wakeKing(run, events); sacrifice.begin(run); }
}

/** The Keeper's life: a blow takes by its harm; in the crowd it never runs out; between fights it comes back. */
function wound(run, events) {
  const { story, stepName } = run, spec = run.tuning.vigil.life;
  if (typeof story.life !== 'number') story.life = 1;
  const was = story.life;
  for (const e of events) if (e.type === 'hurt') story.life = Math.max(0, story.life - (spec[e.harm] ?? spec.light) * (e.by === 'shadow' ? spec.king : e.by === 'colossus' ? (spec.guardian ?? 1) : 1));
  if (story.life < 1e-9) story.life = 0;
  if (stepName === 'bridge' || stepName === 'horde') story.life = Math.max(spec.floor, story.life);
  // Against the guardian an empty bar is his catch (its own scene): the rules say so once.
  if (stepName === 'colossus' && was > 0 && story.life <= 0) events.push({ type: 'lifeOut' });
  const fighting = run.enemies.some(e => e.hp > 0 && !['dead', 'dying', 'wake'].includes(e.state));
  if (!fighting && stepName !== 'fall') story.life = Math.min(1, story.life + spec.back / 60);
}

function update(run, events) {
  const { tuning, stepName, stepTick, hero } = run, spec = tuning.vigil;
  wound(run, events);
  // The first live tick of the night: Tavi runs up with the news.
  if (stepName === 'bridge' && stepTick === spec.first.at) firstShades(run, events);
  if (stepName === 'bridge') {
    // On the square, or when the bridge has waited long enough, the crowd comes; first shades still standing are part
    // of its first wave.
    if (distance(hero, SQUARE) < SQUARE.r - spec.enter && stepTick > spec.first.at || stepTick >= spec.bridge) {
      changeStep(run, 'horde', events);
      startWave(run, 1, events, crowd(run).filter(e => e.hp).length);
    }
  } else if (stepName === 'horde') horde(run, events);
  else if (stepName === 'colossus') {
    // The bridge falls metre by metre from its stub outwards: its stones crumble, heard four times a second.
    const fall = spec.collapse, metres = Math.ceil(BRIDGE.south - BRIDGE.foot - BRIDGE.stub), t = stepTick - fall.after;
    if (t >= 0 && t < metres * fall.metre && t % 15 === 0) events.push({ type: 'crumble', x: 0, z: BRIDGE.foot + BRIDGE.stub + t / fall.metre });
    guardianFight(run, events);
    guardianMoments(run, events);
  }
  else if (stepName === 'king') {
    // Tavi calls the way up from the stair's foot, if the Keeper has not set off.
    if (stepTick === 150 && hero.z > STAIR.from - 1) say(run, events, 'climb');
    kingFight(run, events);
  }
  else if (stepName === 'fall') {
    for (const [at, line] of SACRIFICE.lines) if (stepTick === at) say(run, events, line);
  }
  // Tavi follows what the night did this tick.
  followPupil(run, events);
  if (stepName === 'fall' && stepTick >= spec.passage && run.status === 'play') {
    run.status = 'won';
    events.push({ type: 'won' });
  }
}

export const vigil = {
  name: 'vigil', steps, prologue: true,
  // tells: 'body': the marks of a blow stay in the rules, the picture shows them on the foe and not on the ground.
  rules: { jump: true, hearts: false, fire: true, push: 1.1, tells: 'body', arsenal: true }, ...ground, solids, start, setup, update,
  // No card can be won here, and nothing of it is saved.
  kept: ({ cards }) => cards.length ? null : {}
};
