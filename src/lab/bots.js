import { dashLength, dashPath, dashProtected, groundDashStride } from '../sim.js';
import { aimAt, arsenalOn, burning, chain, dawnReady, gaitOf, has, knows, picksWeapon, taviOn, weaponsOf } from '../arsenal.js';
import { seeded } from '../cards.js';
import { body, clearRay, distance, facing, facingToward, hittable, lowBlow, touches } from '../enemies.js';
import { floor, groundOf } from '../levels/ground.js';
import { DT, STEP_UP } from '../space.js';
import { PLACES, SECRET_CHESTS, STONES, TOWER, TOWER_WAY, ground } from '../levels/meadow/land.js';
import { goalOf } from './places.js';
import { aside, forestOrder, wanderer } from './forest.js';
import { listenerOrder } from './cave.js';
import { shoreWalker, shoreWanderer } from './shore.js';
import { edgeAt } from '../blows.js';
import { levelOf } from '../levels/index.js';
import { directions, REACTION } from './dodge.js';
import { SQUARE } from '../levels/isle/hearth/village.js';
import { BOWL } from '../levels/isle/meadow/land.js';
import { WHOLE } from './stair.js';
import { caveWalker } from './cave.js';
import { huntBot } from './hunt.js';

// How people see a warning: the share they miss, and the ticks before they act on it. `careful` never misses.
const EYES = { clumsy: { miss: .25, from: 19, spread: 12 }, skilled: { miss: .08, from: 16, spread: 11 } };
const open = ['recover', 'dizzy', 'tired', 'flinch', 'kneel', 'open', 'stun', 'stuck', 'stagger', 'downed', 'rising'];

export function newMemory(seed = 1) {
  return { random: seed >>> 0, calls: 0, noticed: {}, misses: 0, inGap: false, look: 0 };
}

function draw(memory) {
  const value = seeded(memory.random, 0)();
  // Keep the generator's next starting state in JSON so a restored bot makes the same mistakes.
  memory.random = (memory.random + 0x9e3779b9) >>> 0;
  return value;
}

function toward(a, b, speed = 1) {
  const gap = distance(a, b);
  return gap < .025 ? {} : { x: (b.x - a.x) * speed / gap, z: (b.z - a.z) * speed / gap };
}

function nearest(run, careful) {
  let target, best = Infinity;
  for (const e of run.enemies) {
    const gap = distance(run.hero, e);
    if (e.state === 'dead' || e.state === 'sleep' && gap >= run.tuning.enemy.notice) continue;
    // In the forest a careful person goes for the one lying open (a thornling at the end of its roll back) even a
    // few metres further: turning between two thornlings each time one rolls, he reached neither.
    const opened = careful && open.includes(e.state) ? run.part === 'forest' ? 6 : 1 : 0;
    const score = gap - opened + (e.state === 'spawn' ? 3 : 0);
    if (score < best) {
      best = score;
      target = e;
    }
  }
  return target;
}

function marksSeen(run, memory, style) {
  const noticed = {};
  for (const mark of run.marks) {
    if (mark.done) continue;
    noticed[mark.cast] = memory.noticed[mark.cast] ?? (style === 'careful' ? REACTION
      : draw(memory) < EYES[style].miss ? -1 : EYES[style].from + Math.floor(draw(memory) * EYES[style].spread));
  }
  memory.noticed = noticed;
  return run.marks.filter(mark => !mark.done && !mark.forced && noticed[mark.cast] >= 0 && mark.t >= noticed[mark.cast]);
}

/** `wise`: the careful and skilled players also read the King's body and where his blow sets it down; clumsy does not. */
function dodge(run, marks, memory, wise = false) {
  const { hero, tuning, gates, solids } = run;
  const ground = groundOf(run), sequence = marks.some(mark => marks.some(other => other !== mark && other.cast === mark.cast));
  // Plan around the bodies as well as walls when several blows have to be cleared in succession, and round the King
  // always: a way out past his flank is no way out (the vigil); the isle keeps the way out its fights were measured with.
  const isle = levelOf(run).isle, duel = sequence && !isle;
  const radius = tuning.hero.radius + (duel ? .16 : .075);
  // Old Antler's body is the size of a house: a roll through it ends inside it, and the body shoves the hero back out
  // into the blow. Only bodies that big count on the isle.
  const bodies = isle ? run.enemies.filter(e => body(e) && e.radius >= 2.5).map(e => ({ x: e.x, z: e.z, r: e.radius }))
    : run.enemies.filter(e => body(e) && (sequence || wise && ['shadow', 'colossus'].includes(e.type))).map(e => ({ x: e.x, z: e.z, r: e.radius }));
  // Where a travelling blow sets his body down is no place to stand at that moment: his landing shoves a body there.
  const landings = isle ? [] : run.enemies.filter(e => wise && ['shadow', 'colossus'].includes(e.type) && e.to && e.state === 'tell')
    .map(e => ({ x: e.to.x, z: e.to.z, r: e.radius + tuning.hero.radius + .1, t: Math.max(1, e.stateTicks - e.stateTick) }));
  const occupied = bodies.length ? [...solids, ...bodies] : solids;
  const danger = marks.filter(mark => touches(mark, hero, radius));
  if (!danger.length) {
    delete memory.dodge;
    return null;
  }
  const rolling = hero.state === 'dash' && (hero.stateTick < dashLength(hero, tuning.dash) || hero.dashCooldown > 1);
  // The Keeper may roll out of a blow from the tick after its first contact (design decision 18).
  const rollOut = hero.state === 'strike' && hero.move && hero.contactAt != null && run.tick > hero.contactAt && !hero.pending;
  if (rolling || hero.state === 'strike' && hero.strikePhase !== 'recovery' && !rollOut) return memory.dodge?.order ?? {};
  if (danger.every(lowBlow)) {
    const left = Math.min(...danger.map(mark => mark.total - mark.t));
    return { jump: !hero.air && left <= Math.floor(tuning.jump.air * .4) };
  }
  const left = Math.min(...danger.map(mark => Math.max(1, mark.total - mark.t)));
  const last = Math.max(...marks.map(mark => Math.max(1, mark.due - run.tick)));
  const key = danger.map(mark => mark.id).join(',');
  if (memory.dodge?.key === key && memory.dodge.until >= run.tick) return memory.dodge.order;
  const dashReady = hero.dashCooldown <= 1 && !hero.air && !run.buttons.dash;
  const gait = gaitOf(run), speed = gait.speed / 60, roll = { roll: true }, length = dashLength(roll, tuning.dash);
  let best = null, steps = Infinity;
  for (const dash of dashReady ? [false, true] : [false]) {
    for (const direction of directions) {
      const point = { x: hero.x, z: hero.z };
      let clearAt = Infinity, safe = true, ramp = hero.ramp, blocked = false;
      for (let t = 1; t <= last; t++) {
        const rolling = dash && t <= length;
        const stride = rolling ? dashPath(roll, tuning.dash, t) - dashPath(roll, tuning.dash, t - 1)
          : speed * Math.min((ramp + .5) / gait.ramp, 1);
        ramp = rolling ? 0 : ramp + 1;
        // Once walking has cleared the marks, the bot can stand there; a roll must finish its path.
        if (rolling) {
          if (!blocked) blocked = groundDashStride(run, point, direction.x * stride, direction.z * stride, stride);
        } else if (clearAt === Infinity) ground.slide(point, direction.x * stride, direction.z * stride, tuning.hero.radius, gates, occupied);
        if (duel && !rolling) ground.settle(point, tuning.hero.radius, gates, occupied);
        // A drop is no way out either: on the isle a ravine is not a hole, but nobody climbs back from it.
        if (ground.hole(point.x, point.z, run) || run.hero.y !== undefined && levelOf(run).isle && edgeAt(run, point, run.hero.y)) { safe = false; break; }
        const protectedTick = rolling && dashProtected(roll, tuning.dash, t - 1);
        const threatening = marks.filter(mark => !lowBlow(mark) && touches(mark, point, radius));
        if (!protectedTick && threatening.some(mark => Math.max(1, mark.due - run.tick) === t)) { safe = false; break; }
        if (!protectedTick && landings.some(l => l.t === t && distance(point, l) < l.r)) { safe = false; break; }
        if (isle && !rolling && bodies.some(b => distance(point, b) < b.r + tuning.hero.radius - .05)) { safe = false; break; }
        if (!threatening.length) clearAt = Math.min(clearAt, t);
      }
      const cost = Math.min(clearAt, last);
      if (safe && cost < steps) {
        steps = cost;
        best = { ...direction, dash };
      }
    }
    // Save the roll if a walk gets clear with time to spare.
    if (best && steps <= left - 3) break;
  }
  if (!best) return {};
  const order = { x: best.x, z: best.z };
  memory.dodge = { key, until: run.tick + 6, order };
  return best;
}

function rush(run, enemy, memory, style) {
  const { hero, tuning } = run, gap = distance(hero, enemy);
  const move = toward(hero, enemy), reach = tuning.sword.reach + enemy.radius + (run.cards.includes('edge') ? tuning.cards.edgeReach : 0);
  const pulse = run.tick % 6 === 0 && memory.pulseAt !== run.tick;
  if (pulse) memory.pulseAt = run.tick;
  if (style === 'masher') return { ...move, strike: pulse };
  // Far off it holds run; close by it rolls and strikes.
  if (style === 'dasher') {
    const free = hero.state === 'move' && !hero.air && !hero.dashCooldown &&
      !run.buffer.strike && !run.buffer.jump && !run.buttons.dash;
    const finishing = hero.state === 'strike' && (hero.move ? hero.move.last : hero.strikeIndex === 2);
    return gap > reach + 3 ? { ...move, run: true } : { ...move, strike: pulse && !finishing, dash: free };
  }
  if (style === 'circler') {
    const { x = 0, z = 0 } = move;
    if (gap < reach - .1 && pulse) return { ...move, strike: true };
    if (gap < reach + .4) return { x: z + x * .45, z: -x + z * .45 };
  }
  // Once a power is taken, the clumsy player falls back to separate taps as the familiar chains change.
  const changed = style === 'clumsy' && Object.values(run.story.powers ?? {}).some(power => !power);
  const canStrike = !changed || hero.state === 'move';
  return { ...move, strike: pulse && gap < reach && canStrike };
}

/** Where the player picks the weapon (keeper-weapons), the order that takes `weapon` into the hand first, or null. */
function takeWeapon(run, weapon) {
  if (!picksWeapon(run) || run.hero.weapon === weapon || !weaponsOf(run).includes(weapon)) return null;
  return run.hero.state === 'move' ? { weapon } : null;
}

/**
 * The weapon a practised player takes for this foe (keeper-weapons), or null to leave it to the holds: in a crowd the
 * sword (its wheel), the armoured soldier the hammer, a file of shades ahead the spear, the King the spear (it reaches
 * him in his leaps); the guardian is left to heldStrike (hammer close, spear far).
 */
export function weaponFor(run, enemy) {
  const { hero } = run;
  if (enemy.type === 'colossus') return null;
  const near = run.enemies.filter(e => hittable(e) && distance(hero, e) - e.radius < 4);
  if (near.length >= 4) return 'sword';
  if (enemy.type === 'soldier' && !enemy.armorBroken) return 'hammer';
  if (enemy.type === 'shadow') return 'spear';
  const { fx, fz } = facingToward(hero, enemy);
  const ahead = run.enemies.filter(e => {
    if (!hittable(e)) return false;
    const dx = e.x - hero.x, dz = e.z - hero.z, along = dx * fx + dz * fz;
    return along > 0 && along < 7 && Math.abs(dx * fz - dz * fx) < 1.2;
  });
  return ahead.length >= 3 ? 'spear' : 'sword';
}

/**
 * The first press of a hold, kept until the finisher has been chosen. A spear is released just after that. Where the
 * player picks the weapon, the hammer comes into the hand for a foe close in front (the crack), else the spear.
 */
function heldStrike(run, enemy) {
  const { hero } = run;
  const aim = toward(hero, enemy, .01);
  if (hero.state === 'strike' && hero.press) return { ...aim, hold: hero.press.held < run.tuning.keeper.hold + 1 };
  const close = distance(hero, enemy) - (enemy.radius ?? 0) < run.tuning.keeper.throw.near;
  const take = takeWeapon(run, close ? 'hammer' : 'spear');
  if (take) return { ...aim, ...take };
  return { ...aim, strike: !run.buttons.strike, hold: true };
}

function guardianAnswer(run, enemy, marks, style) {
  const { hero, tuning } = run;
  if (hero.state === 'strike' && hero.press) return heldStrike(run, enemy);
  if (hero.air || hero.state !== 'move') return null;
  const stone = marks.find(mark => mark.block);
  if (!stone) return null;
  const left = stone.due - run.tick, gap = distance(hero, enemy);
  // Run under the stone, then meet its descent with the hammer. It needs a foe close at the start of a hold.
  const near = enemy.radius + tuning.keeper.throw.near;
  if (style === 'skilled' && distance(stone, enemy) <= 9.5 && left >= 44 && gap < near + (left - 44) * tuning.keeper.gait.sprint / 60) {
    if (gap > near - .1) return { ...toward(hero, enemy), run: true };
    if (left > 45) return {};
    if (hero.haste === 0 && clearRay(run, hero, enemy)) return heldStrike(run, enemy);
  }
  // From farther away the spear meets the stone in flight, leaving time to roll if it missed.
  if (gap > near + .7 && gap < tuning.keeper.throw.range && left >= 53 && left <= 70 && clearRay(run, hero, enemy)) {
    return heldStrike(run, enemy);
  }
  return null;
}

/**
 * The Keeper's holds as a practised player uses them (design decision 18): a throw at a foe far ahead with none close,
 * and in a crowd a finisher held after two or three taps (the storm, the wheel). Gives the order, or null.
 */
function keeperHold(run, memory) {
  const { hero } = run;
  // Tavi on the isle has no holds: one button stays one button.
  if (taviOn(run)) return null;
  if (memory.holdLeft > 0) {
    memory.holdLeft--;
    return { ...memory.holdWay, strike: memory.holdLeft === memory.holdFrom - 1, hold: true };
  }
  if (!arsenalOn(run) || hero.air) return null;
  const near = run.enemies.filter(e => hittable(e) && distance(hero, e) - e.radius < 4);
  const start = (ticks, way = {}) => {
    Object.assign(memory, { holdLeft: ticks, holdFrom: ticks, holdWay: way });
    return keeperHold(run, memory);
  };
  if (hero.state === 'move' && !near.length && has(run, 'spear') && !run.buttons.strike) {
    const target = aimAt(run, hero, facing(hero)) ?? run.enemies.find(e => hittable(e) && distance(hero, e) > 6 && distance(hero, e) < 20);
    if (target && distance(hero, target) > 6) return takeWeapon(run, 'spear') ?? start(16, toward(hero, target));
  }
  // In a crowd the sword's fire wheel: two taps and a hold.
  if (near.length >= 4 && hero.state === 'move' && takeWeapon(run, 'sword')) return takeWeapon(run, 'sword');
  if (near.length >= 4 && hero.state === 'strike' && hero.move && !hero.move.finisher && hero.strikePhase === 'recovery' &&
    hero.strikeIndex >= 1 && !run.buttons.strike) return start(15);
  return null;
}

/**
 * How a practised person times a counter. The glint shows 12 ticks (200 ms) before the landing, less than a person's
 * reaction to something new (about 250 ms), so a counter is a guess from the wind-up that the glint confirms: the
 * press lands around 5 ticks before the blow with a spread of about 3.5 ticks (60 ms, the spread of a practised
 * player's timing on a rhythm cue). A press outside 1-8 is a miss: too early, it is an ordinary strike that the blow
 * then hits; too late, the blow lands. A third of white blows the person does not try to answer and rolls away instead.
 * The same for every fight, so the bot measures the fights, not itself.
 */
export const COUNTER_HAND = { aim: 5, spread: 3.5, tries: 2 / 3 };

/**
 * The counter, as a person learns it: a white glint is the cue. `careful` presses five steps before the landing;
 * `skilled` aims for that too with COUNTER_HAND's spread and tries. Nobody presses within the 24 steps after another
 * press: that is what breaks the counter.
 */
function answer(run, marks, memory, style) {
  const { hero, tuning } = run;
  if (!knows(run, 'counter') || hero.air) return null;
  // A parry waits for its blow: stand and face it, do not run from it.
  const waiting = hero.parry && run.enemies.find(foe => foe.id === hero.parry.id);
  if (waiting) return toward(hero, waiting, .05);
  if (run.pressed || !['move', 'strike'].includes(hero.state)) return null;
  if (hero.state === 'strike' && hero.strikePhase !== 'recovery') return null;
  if ((run.clock ?? 0) + 1 - (run.press?.at ?? -1e9) < tuning.tavi.counter.rest) return null;
  for (const mark of marks) {
    const e = run.enemies.find(foe => foe.id === mark.enemyId);
    const lead = run.freeze + mark.due - run.tick - 1;
    if (!e || mark.glint !== 'white' || !touches(mark, hero, tuning.hero.radius)) continue;
    // A thornling sent rolling back by a counter lies open nine metres off, and its fellow's roll comes meanwhile:
    // countering every roll, a careful bot sent them back and forth for two minutes. One that is hurt is only stepped
    // away from, and struck where its roll ends.
    if (style === 'careful' && e.type === 'thornling' && e.hp < e.maxHp && run.enemies.some(f => f !== e && f.type === 'thornling' && f.hp > 0)) continue;
    memory.aim ??= {};
    if (memory.aim[mark.cast] === undefined) {
      if (style === 'careful') memory.aim[mark.cast] = COUNTER_HAND.aim;
      else if (draw(memory) >= COUNTER_HAND.tries) memory.aim[mark.cast] = -1;
      else {
        // A normal spread from two draws (Box-Muller); a press later than the landing is a press at it.
        const g = Math.sqrt(-2 * Math.log(Math.max(1e-9, draw(memory)))) * Math.cos(2 * Math.PI * draw(memory));
        memory.aim[mark.cast] = Math.max(0, Math.round(COUNTER_HAND.aim + COUNTER_HAND.spread * g));
      }
    }
    if (memory.aim[mark.cast] < 0 || lead < memory.aim[mark.cast]) continue;
    // Before the glint it only waits; the press comes after it.
    if (run.tick < mark.due - tuning.tavi.counter.glint) return toward(hero, e, .05);
    // Waiting for the moment: face the foe, stand, press on the step it chose.
    return { ...toward(hero, e, .05), strike: lead === memory.aim[mark.cast] };
  }
  return null;
}

function fight(run, enemy, memory, style) {
  const { hero, tuning } = run;
  const careful = style === 'careful' || style === 'skilled';
  const marks = careful || style === 'clumsy' ? marksSeen(run, memory, style) : [];
  const parry = careful && answer(run, marks, memory, style);
  if (parry) return parry;
  if (enemy.type === 'colossus' && careful) {
    const answer = guardianAnswer(run, enemy, marks, style);
    if (answer) return answer;
  }
  const evade = marks.length && dodge(run, marks, memory, careful);
  if (evade) { memory.holdLeft = 0; return evade; }
  // Stay in the gap until the last of the King's four pillars has struck, even if only one warning is left.
  if (careful && enemy.type === 'shadow' && marks.some(mark => mark.move === 'pillars')) {
    memory.holdLeft = 0;
    return {};
  }
  const held = careful && enemy.type !== 'colossus' && keeperHold(run, memory);
  if (held) return held;
  // A practised player takes the weapon that answers this foe, at most once a second.
  if (careful && hero.state === 'move' && !(memory.tookAt > run.tick - 60)) {
    const want = weaponFor(run, enemy), take = want && takeWeapon(run, want);
    if (take) { memory.tookAt = run.tick; return { ...toward(hero, enemy), ...take }; }
  }
  if (!careful) {
    if (style === 'clumsy' && memory.calls % 31 === 0 && draw(memory) < .35) memory.look = 6 + Math.floor(draw(memory) * 12);
    if (style === 'clumsy' && memory.look > 0) {
      memory.look--;
      return {};
    }
    return rush(run, enemy, memory, style);
  }
  const gap = distance(hero, enemy), reach = tuning.sword.reach + enemy.radius + (run.cards.includes('edge') ? tuning.cards.edgeReach : 0);
  // At the guardian use the Keeper's own sword range when answering an opening.
  const attackReach = enemy.type === 'colossus' ? tuning.keeper.slash.reach + enemy.radius : reach;
  // A guardian's short recovery is no opening: it strikes again at once. There a careful person waits for a real one.
  // A pretender that stands as a tree is chopped as a tree (four blows fell it): waiting for it to move never ends,
  // since it walks only while nobody looks.
  const opening = enemy.guardian ? ['open', 'stun', 'dizzy'].includes(enemy.state) : open.includes(enemy.state) || enemy.pretends;
  const attack = opening && gap < attackReach + .15 && clearRay(run, hero, enemy);
  // A long exposed guardian opening allows a deliberate heavy hit, or a spear if it is out of reach.
  if (enemy.type === 'colossus' && attack && ['downed', 'stuck', 'stagger', 'tired'].includes(enemy.state) &&
      enemy.stateTicks - enemy.stateTick > 30 && hero.state === 'move' && !hero.air) return heldStrike(run, enemy);
  if (enemy.type === 'colossus' && hero.state === 'move' && !hero.air && open.includes(enemy.state) &&
    gap > enemy.radius + tuning.keeper.throw.near + .7 && gap < tuning.keeper.throw.range && clearRay(run, hero, enemy)) {
    return heldStrike(run, enemy);
  }
  // A guardian whose place names where to stand while it is not open (`stand`, plain data its place keeps: Mother Tide
  // in her walls, the trench's middle where she lands open), a careful person goes there instead of at its body.
  const stand = enemy.guardian && !opening ? enemy.stand : null;
  if (stand) {
    if (distance(hero, stand) < .8) return {};
    const order = toward(hero, stand);
    if (!marks.length) return order;
    // After dodging, don't walk back into a warning while any of its hits are still due.
    // Follow a ramp underfoot, but don't project a jump or a step off a ledge onto the floor below.
    const stride = gaitOf(run).speed * DT;
    const next = { x: hero.x + order.x * stride, z: hero.z + order.z * stride, y: hero.y, tall: hero.tall };
    if (!hero.air && !hero.vy) {
      const under = floor(run, next.x, next.z, hero.y);
      if (under && hero.y - under.y <= STEP_UP + 1e-9) next.y = under.y;
    }
    return marks.some(mark => !touches(mark, hero, tuning.hero.radius) && touches(mark, next, tuning.hero.radius)) ? {} : order;
  }
  let approach = marks.some(mark => !lowBlow(mark) && touches(mark, enemy, .4)) ? {} : toward(hero, enemy);
  if (enemy.type === 'colossus' && hero.hit && !clearRay(run, hero, enemy)) {
    const direct = toward(hero, enemy);
    approach = { x: (direct.x ?? 0) - (direct.z ?? 0), z: (direct.z ?? 0) + (direct.x ?? 0) };
  }
  // With a burning blade over grass each blow sets the grass alight round the hero: a careful person strikes one blow
  // at a time there and steps out of what it lit, never the long third blow that holds him in it.
  const singly = run.part === 'forest' && burning(run);
  // A blow pressed in the last one's recovery starts at once.
  if (attack) return { ...aside(run, toward(hero, enemy)), strike: !run.buttons.strike && !hero.air && (!singly || hero.state === 'move') };
  if (enemy.type === 'colossus' && !marks.length && (enemy.state === 'move' || enemy.state === 'tell' && enemy.stateTicks - enemy.stateTick >= 38) &&
      gap < attackReach && clearRay(run, hero, enemy))
    return { ...toward(hero, enemy), strike: !run.buttons.strike && !hero.air };
  if (marks.length && marks.some(mark => mark.kind === 'line' && mark.t >= mark.total)) return {};
  // In the forest a careful person does not walk back into a warning just stepped out of: he waits at its edge (the
  // meadow's fights keep the way they were measured with).
  const next = approach.x !== undefined && { x: hero.x + approach.x * .5, z: hero.z + approach.z * .5 };
  if (run.part === 'forest' && next && marks.some(mark => touches(mark, next, tuning.hero.radius))) return {};
  return gap < reach - .48 ? {} : aside(run, approach);
}

function follow(run, memory, style) {
  const { hero } = run, target = goalOf(run);
  if (!target) return {};
  if (style === 'clumsy' && memory.calls % 131 === 1 && draw(memory) < .48) memory.look = 18 + Math.floor(draw(memory) * 32);
  if (memory.look > 0) {
    memory.look--;
    return {};
  }
  if (target.do === 'jump') {
    if (style === 'clumsy' && memory.misses < 2) {
      if (hero.state === 'fallen' && !memory.inGap) {
        memory.inGap = true;
        memory.misses++;
      } else if (hero.state !== 'fallen') memory.inGap = false;
      return { z: -1 };
    }
    return { ...toward(hero, target), jump: !hero.air };
  }
  if (target.do === 'strike' && distance(hero, target) < .38) {
    return { z: -1, strike: hero.state === 'move' && !run.buttons.strike };
  }
  return toward(hero, target, style === 'clumsy' ? .86 : 1);
}

// The explorer's way to the three secrets of the meadow, then on along the path like the walker.
// walk: to the point; cut: strike at the bush until it is down; jump: run at the stone and leap at the water's edge; open: walk to the chest.
const point = (x, z) => ({ do: 'walk', x, z });
const thicket = [101, 102, 103];                    // the bushes of the nook's neck, from its mouth in
const [nook, sea, top] = SECRET_CHESTS;
const shore = point(21.3, 45.3), stones = STONES.map(({ x, z }) => ({ do: 'jump', x, z }));
const tower = TOWER_WAY.map(([x, z]) => point(x, z));
export const EXPLORER_ROUTE = [
  point(-12, 78), point(-19.5, 57.6), point(-22.6, 58.3),
  { do: 'cut', id: thicket[0], from: point(-22.6, 58.4) }, { do: 'cut', id: thicket[1], from: point(-23.6, 58.5) },
  { do: 'cut', id: thicket[2], from: point(-24.7, 58.5) },
  { do: 'open', chest: nook.name, x: nook.x + 1.3, z: nook.z },
  point(-22.6, 58.3), point(-19.5, 57.6), ...tower,
  { do: 'open', chest: top.name, x: top.x, z: top.z + 1.1 },
  ...[...tower].reverse(), point(21.3, 50), shore, ...stones,
  { do: 'open', chest: sea.name, x: sea.x - 1.1, z: sea.z },
  ...stones.slice(0, -1).reverse(), { ...shore, do: 'jump' }
];

// A bot started anew (the lab's run command) picks up where it stands: at the nearest leg, in height too, that it still
// needs. A leg is needed while its secret is still to find, and the ways back are needed by where the hero is: the way down
// while on the tower, the jumps back while offshore.
const NOOK_OPEN = EXPLORER_ROUTE.findIndex(leg => leg.chest === 'thicket'), TOWER_DOWN = EXPLORER_ROUTE.findIndex(leg => leg.chest === 'tower') + 1;
const DOWN_END = TOWER_DOWN + TOWER_WAY.length, SEA_OPEN = EXPLORER_ROUTE.findIndex(leg => leg.chest === 'stones');
const secretOf = i => i <= NOOK_OPEN ? 'thicket' : i < TOWER_DOWN ? 'tower' : 'stones';
const onTower = ({ x, z }) => Math.hypot(x - TOWER.x, z - TOWER.z) < TOWER.ring + 1.3;     // the way's start included
const offshore = ({ x, z }) => x > 23.5 && z > 42 && z < 48.5;
// The ways out go by where the hero is alone, whatever has been found: out of the nook, down the tower, back from the sea.
function needed(i, { story: { found }, hero }) {
  if (i > NOOK_OPEN && i <= NOOK_OPEN + 2) return hero.x < -21;
  if (i >= TOWER_DOWN && i < DOWN_END) return onTower(hero);
  if (i > SEA_OPEN) return offshore(hero);
  return !found.includes(secretOf(i));
}
function resume(run) {
  const { hero } = run, inNook = hero.x < -26;
  let best = EXPLORER_ROUTE.length, score = Infinity;
  EXPLORER_ROUTE.forEach((leg, i) => {
    if (!needed(i, run)) return;
    if (secretOf(i) === 'thicket' && (inNook ? i < NOOK_OPEN : i === NOOK_OPEN)) return;     // the nook's wall stands between
    const at = leg.from ?? leg, y = leg.do === 'open' ? SECRET_CHESTS.find(c => c.name === leg.chest).y : ground.height(at.x, at.z);
    const gap = Math.hypot(hero.x - at.x, hero.z - at.z) + 3 * Math.abs(hero.y - y);
    if (gap < score) { score = gap; best = i; }
  });
  return best;
}

function explore(run, memory) {
  const { hero } = run;
  // The meadow's grass only; from the cove the walker's own way leads up the ledge first.
  if (run.level !== 'meadow' || run.stepName !== 'grass' || hero.z > 94) return null;
  memory.leg ??= resume(run);
  for (;;) {
    let leg = EXPLORER_ROUTE[memory.leg];
    // At the end with a secret still to find (a bot that started midway), it goes back for it.
    if (!leg && SECRET_CHESTS.some(c => !run.story.found.includes(c.name))) {
      const again = resume(run);
      if (again < memory.leg) leg = EXPLORER_ROUTE[memory.leg = again];
    }
    if (!leg) return null;
    if (!needed(memory.leg, run)) { memory.leg++; continue; }
    if (leg.do === 'cut') {
      if (run.story.cut.includes(leg.id)) { memory.leg++; continue; }
      if (distance(hero, leg.from) > .3) return toward(hero, leg.from);
      const bush = PLACES.bushes.find(b => b.id === leg.id), aim = toward(hero, bush, .02);
      return { ...aim, strike: hero.state === 'move' && !run.buttons.strike };
    }
    if (leg.do === 'open') {
      if (run.story.found.includes(leg.chest)) { memory.leg++; continue; }
      return toward(hero, leg);
    }
    const near = leg.do === 'jump' ? .5 : .35;
    if (distance(hero, leg) < near && !hero.air && hero.state !== 'fallen') { memory.leg++; continue; }
    let order = toward(hero, leg);
    // Head-on against something round (a chest, a trunk) it steps aside instead of pushing forever.
    if (hero.hit && order.x !== undefined) order = { x: order.x - order.z * .6, z: order.z + order.x * .6 };
    if (leg.do !== 'jump' || hero.air) return order;
    // Leap where the next steps would be over water.
    const ground = groundOf(run), ahead = .25;
    return { ...order, jump: ground.hole(hero.x + (order.x ?? 0) * ahead, hero.z + (order.z ?? 0) * ahead, run) };
  }
}

// The Keeper's Dawn: a bot that strikes lets it go once it is full and foes stand within half its reach, on the ground.
// The careful ones wait until no warning is under their feet. Elsewhere the Dawn is never ready, so nothing changes.
function dawn(run, style) {
  const { hero, tuning } = run;
  if (style === 'idle' || run.status !== 'play' || !dawnReady(run) || run.buttons.power || hero.air || hero.state === 'strike') return false;
  const near = run.enemies.some(e => e.state !== 'dead' && e.state !== 'sleep' && distance(hero, e) <= tuning.keeper.dawn.reach / 2);
  const careful = style === 'careful' || style === 'skilled';
  return near && !(careful && run.marks.some(mark => !mark.done && touches(mark, hero, tuning.hero.radius)));
}

function player(style, walks, explorer = false) {
  return (run, memory) => {
    if (run.status === 'choosing') {
      const preferred = ['edge', 'quick', 'ember', 'wind', 'heart', 'storm', 'ward', 'luck', 'fleet', 'seeker'].find(id => run.offer.includes(id));
      const choice = style === 'clumsy' ? Math.floor(draw(memory) * run.offer.length) : run.offer.indexOf(preferred);
      return { choose: Math.max(0, choice) };
    }
    memory.calls++;
    let order = {};
    // The forest's riddle, torches, roots and bowl (lab/forest.js); its fights are the bot's own.
    // The cave's Listener, who only hears (lab/cave.js): a person who has learnt her.
    const own = style !== 'idle' ? forestOrder(run, memory, style, walks) ?? listenerOrder(run, memory, style) : null;
    if (own) {
      const { x = 0, z = 0, strike = false, dash = false, jump = false, power = false, powerHeld = false, run: running = false } = own;
      return { x, z, strike, dash, jump, run: running, power, powerHeld };
    }
    if (run.status === 'play' && style === 'idle' && walks) {
      order = follow(run, memory, style);
    } else if (run.status === 'play' && style !== 'idle') {
      const enemy = nearest(run, style === 'careful' || style === 'skilled');
      if (enemy) order = fight(run, enemy, memory, style);
      else if (walks) order = (explorer && explore(run, memory)) || follow(run, memory, style);
    }
    const { x = 0, z = 0, strike: pressed = false, dash = false, jump = false, run: running = false, hold = false, weapon } = order;
    // keeper-weapons: a player who sees a press still waiting does not type more ahead (the rules keep two).
    const strike = pressed && !(picksWeapon(run) && run.buffer.presses?.length);
    return { x, z, strike, dash, jump, run: running, ...hold ? { hold: true } : {}, ...weapon ? { weapon } : {}, ...dawn(run, style) ? { power: true } : {} };
  };
}

export const BOT_NAMES = ['idle', 'masher', 'chaser', 'circler', 'dasher', 'clumsy', 'careful'];
export const BOTS = Object.fromEntries(BOT_NAMES.map(name => [name, player(name, false)]));
/**
 * Bots of the lab that no fight knows (the fights tool plays BOT_NAMES only). `glider`: from the crag's top it leaps,
 * holds the cloak open, steers in the world for the Hearth's square and lets go over it, as the first flight is flown.
 */
/** The hunt's players (src/lab/hunt.js) for live play and the lab's runs: `huntWalker`, `huntClumsy`, `huntRunner`. */
const huntPlayer = style => { let bot = null, of = null; return (run, memory) => { if (of !== memory) { of = memory; bot = huntBot(style); } return bot(run); }; };
import { summitWalker } from './summit.js';
export const LAB_BOTS = {
  summitWalker: (run, memory) => summitWalker(run, memory, BOTS.careful),
  // The cave from the Hearth's east road to the Listener's hall, the spear only (src/lab/cave.js, isle-cave).
  cave: (run, memory) => caveWalker(run, memory),
  huntWalker: huntPlayer('walker'), huntClumsy: huntPlayer('clumsy'), huntRunner: huntPlayer('runner'),
  /** Every room and deck of the forest, the view turning (check.py forest's eye test): src/lab/forest.js. */
  wanderer,
  /** The shore's road with the spear alone (src/lab/shore.js): bells, floater, ebb, the Dawn, back to the ledge. */
  shoreWalker: (run, memory) => shoreWalker(run, memory),
  /** The shore's eye test: a tour of the places where walls stand close (src/lab/shore.js). */
  shoreWanderer: (run, memory) => shoreWanderer(run, memory),
  /**
   * The chapter's end as a player goes it, for live measures (the bench's `?lab` and `__lab.drive`): in the memory it
   * faces Orrin and answers each white blow a few ticks before it lands (the counter); back on the crag it flies as the
   * glider; on the Hearth it walks to the square. Through the films it presses nothing.
   */
  chapter(run, memory) {
    const { hero } = run;
    if (run.part === 'terrace') {
      const orrin = run.enemies.find(e => e.type === 'orrin');
      if (!orrin) return {};
      const dx = orrin.x - hero.x, dz = orrin.z - hero.z, d = Math.hypot(dx, dz) || 1;
      const due = run.marks.filter(m => m.enemyId === orrin.id && !m.done && (m.glint ?? 'white') === 'white')
        .map(m => run.freeze + m.due - run.tick - 1).filter(n => n >= 3 && n <= 7);
      const strike = due.length > 0 && memory.struck !== run.marks.find(m => m.enemyId === orrin.id && !m.done)?.cast;
      if (strike) memory.struck = run.marks.find(m => m.enemyId === orrin.id && !m.done)?.cast;
      // Near enough to be met (2.2 m), facing him.
      const close = d > 2.2 ? .6 : 0;
      return { x: dx / d * close, z: dz / d * close, strike, choose: 0 };
    }
    if (run.part === 'hearth' && !hero.air) {
      const dx = SQUARE.x - hero.x, dz = SQUARE.z - hero.z, d = Math.hypot(dx, dz) || 1;
      return d < SQUARE.r - 3 ? {} : { x: dx / d, z: dz / d, choose: 0 };
    }
    if (run.part === 'meadow' && run.story?.bowl !== 'lit') {
      // From the Watcher's win: it waits for his sweep, goes out through the breach and up the stair, presses at the bowl.
      if (run.gates.heap !== 'open' || run.story.bowl !== 'cold') return {};
      const way = [[-6, -22.5], [-11, -23], ...WHOLE.map(p => [p[0], p[1]]), [BOWL.x, BOWL.z]];
      let i = memory.way ?? 0;
      while (i < way.length - 1 && Math.hypot(way[i][0] - hero.x, way[i][1] - hero.z) < 1.2) i++;
      memory.way = i;
      const dx = way[i][0] - hero.x, dz = way[i][1] - hero.z, d = Math.hypot(dx, dz) || 1;
      const near = Math.hypot(BOWL.x - hero.x, BOWL.z - hero.z) < BOWL.r + 1.4;
      return near ? { power: run.tick % 12 === 0, powerHeld: run.tick % 12 < 6, choose: 0 } : { x: dx / d, z: dz / d, choose: 0 };
    }
    if (run.film) return {};
    // The leap and the glide as the blind players flew it: west of the ridge (it stands 26 m high on the straight line),
    // then over the Hearth to its square; it jumps only from the meadow's ground.
    // Past the ridge it holds one heading south by the square's west side, out of the fire's warm air (which would hold
    // it up), until it is low; then it lets go and walks into the square.
    if (hero.z <= -165 && !memory.heading) { const hx = -20 - hero.x, hz = -215 - hero.z, h = Math.hypot(hx, hz) || 1; memory.heading = { x: hx / h, z: hz / h }; }
    const to = hero.z > -165 ? { x: -42, z: -170 } : { x: hero.x + memory.heading.x, z: hero.z + memory.heading.z };
    const dx = to.x - hero.x, dz = to.z - hero.z, d = Math.hypot(dx, dz) || 1;
    const ground = groundOf(run).land?.(hero.x, hero.z) ?? 0;
    const over = run.part === 'hearth' && hero.y - ground < 3;
    return { x: over ? 0 : dx / d, z: over ? 0 : dz / d, jump: !hero.air && run.part === 'meadow', jumpHeld: !over, choose: 0 };
  },
  glider(run) {
    const { hero } = run, dx = SQUARE.x - hero.x, dz = SQUARE.z - hero.z, d = Math.hypot(dx, dz), over = d < SQUARE.r;
    // It leaps only from the meadow's ground: once it has landed on the Hearth it stands.
    const jump = !hero.air && run.part === 'meadow';
    return { x: over || run.part === 'hearth' && !hero.air ? 0 : dx / d, z: over || run.part === 'hearth' && !hero.air ? 0 : dz / d, jump, jumpHeld: !over, choose: 0 };
  }
};
// A practised person: sees nearly every warning, but not at once. The measure of how hard the Shadow is.
BOTS.skilled = player('skilled', false);
BOTS.walker = player('careful', true);
// Knows the way to the meadow's secrets: a meadow bot, it walks the level like the walker once they are found.
BOTS.explorer = player('careful', true, true);

export function travel(name) {
  if (!Object.hasOwn(BOTS, name)) throw new Error(`Unknown bot ${name}`);
  return name === 'walker' || name === 'explorer' ? BOTS[name] : player(name, true);
}
