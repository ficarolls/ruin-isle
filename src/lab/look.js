import { dashLength, dashPath, dashProtected } from '../sim.js';
import { levelOf } from '../levels/index.js';
import { FIRE_ROW, POWERS, arsenalOn, dawnReady, firesOf, gaitOf, taviOn } from '../arsenal.js';
import { PLACES } from '../levels/meadow/land.js';
import { body, distance, lowBlow, rayDisc, touches } from '../enemies.js';
import { goalOf } from './places.js';

const hours = [12, 1.5, 3, 4.5, 6, 7.5, 9, 10.5];
const gap = n => `${n.toFixed(1)} m`;
const clock = h => h % 1 ? `${Math.floor(h)}:30` : `${h} o'clock`;
const point = (from, dx, dz, d) => ({ x: from.x + dx * d, z: from.z + dz * d });
const bearing = (x, z, yaw) => {
  const n = Math.round(Math.atan2(z * Math.sin(yaw) - x * Math.cos(yaw), x * Math.sin(yaw) + z * Math.cos(yaw)) / Math.PI * 6);
  return (n + 12) % 12 || 12;
};
// The cave's blind (isle-cave): what they do in their own words, for a hand that cannot see their ears.
const blindWord = e => e.type === 'ringer' && e.state === 'flinch' && e.lift === 0 ? 'on the ground, open'
  : e.listening > 0 ? 'listening for you, hold still' : e.searching ? 'searching where it heard you'
  : e.state === 'roost' ? 'hanging on its roost' : e.state === 'lurk' ? 'waiting, listening' : e.state === 'buried' ? 'under the ground' : null;
const where = (a, b, yaw) => distance(a, b) < .05 ? 'under you' : `${clock(bearing(b.x - a.x, b.z - a.z, yaw))}, ${gap(distance(a, b))}`;
const behavior = {
  sleep: 'asleep', wake: 'waking', spawn: 'appearing', move: 'moving into range', tell: 'winding up',
  strike: 'attacking now', recover: 'recovering', flinch: 'staggered', tired: 'tired, open to attack', dizzy: 'dizzy after a crash',
  open: 'open to attack', stun: 'stunned, open to attack', shift: 'changing its shape',
  roar: 'raging, cannot be hurt', kneel: 'on its knees: strike it to end the duel', dying: 'beaten', caught: 'caught fist scene', stuck: 'fists stuck in stone', stagger: 'staggered by returned block', catch: 'catching the hammer, cannot be hurt', finish: 'being finished'
};
const moves = { blob: 'hop', raider: 'slash', shade: 'slash', tusker: 'charge', sweep: 'low sweep', stones: 'falling stones', slam: 'slam', last: 'scripted final blow',
  fist: 'fist', stamp: 'stamp and spreading ring', smash: 'overhead smash', backhand: 'one-handed reach', throw: 'throwing stone', charge: 'running leap', stomp: 'both hands, twice', rake: 'right claw', back: 'left claw', crush: 'both fists', leap: 'leap', rush: 'rush as smoke', breath: 'fire breath', pillars: 'four pillars of fire' };

function freeWay(run, yaw, h, far = 8) {
  const { hero, tuning, gates, solids } = run, ground = levelOf(run);
  // The same forward and right vectors are used by advance().
  const angle = yaw - h * Math.PI / 6, dx = Math.sin(angle), dz = Math.cos(angle);
  const r = tuning.hero.radius;
  // On the isle the ray runs at the hero's own height: the deck he stands on is not a wall.
  let limit = ground.raycast(hero.x, hero.z, dx, dz, far, gates, [], ground.isle ? hero.y : undefined), reason = 'wall or gate';
  if (limit < far) limit = Math.max(0, limit - r);
  for (const solid of solids) {
    const d = rayDisc(hero.x, hero.z, dx, dz, far, solid, solid.r + r);
    if (d < limit) { limit = d; reason = solid.name ?? (Object.hasOwn(solid, 'id') ? 'bush (the sword cuts it)' : 'obstacle'); }
  }
  // The vigil's crowd stands in the way as the sim's exit check sees it; a guardian's great body too (he shoulders the
  // hero aside), so no way out points into him.
  for (const e of run.enemies) if ((e.ring !== undefined || e.guardian || e.type === 'colossus') && body(e) && (e.x - hero.x) * dx + (e.z - hero.z) * dz > 0) {
    const d = rayDisc(hero.x, hero.z, dx, dz, far, e, e.radius + r);
    if (d < limit) { limit = d; reason = `${e.type} #${e.id}`; }
  }
  for (let d = Math.min(.1, limit); d > 0 && d <= limit; d = Math.min(d + .1, limit)) {
    const p = point(hero, dx, dz, d);
    if (ground.floor && !hero.air) {
      // The isle: supports of every height. An edge is a drop, measured; the walk goes over it.
      // A kerb or a rock's rise is a wall to a walk (a jump goes over): not the drop that may lie past it.
      const high = ground.floor(p.x, p.z, hero.y + 3, run);
      if (high && high.y > hero.y + .3) return { dx, dz, length: d, reason: high.y - hero.y < 1.25 ? `a kerb ${(high.y - hero.y).toFixed(1)} m high (a jump goes over)` : 'rock' };
      const under = ground.floor(p.x, p.z, hero.y, run);
      if (!under) return { dx, dz, length: d, reason: 'edge: a drop to the sea' };
      if (hero.y - under.y > .5) return { dx, dz, length: d, reason: `edge: a drop of ${(hero.y - under.y).toFixed(1)} m` };
    } else if (ground.hole(p.x, p.z, run)) return { dx, dz, length: d, reason: 'hole' };
    if (ground.walk(p.x, p.z) + r > 1e-6) return { dx, dz, length: d, reason: 'edge' };
    if (d === limit) break;
  }
  return { dx, dz, length: limit, reason };
}

/** Seconds until the hero may walk again. */
function lockOf({ hero, tuning, cards }) {
  if (hero.state === 'dash' && hero.roll) return Math.max(0, dashLength(hero, tuning.dash) - hero.stateTick) / 60;
  if (hero.state !== 'strike') return 0;
  const [windup, active] = hero.move?.times ?? (cards.includes('quick') ? tuning.sword.quick : tuning.sword.times)[hero.strikeIndex];
  // The hammer from the sky holds him until it lands, and for its contact after.
  if (hero.move?.motion === 'plunge' && hero.air && hero.stateTick <= windup) return (windup + active - Math.min(hero.stateTick, windup - 1)) / 60;
  // Recovery may already be walked out of.
  return Math.max(0, windup + active - hero.stateTick) / 60;
}

function escape(run, mark, yaw, ways, marks) {
  if (mark.forced) return 'scripted; no dodge';
  const locked = lockOf(run), left = mark.due - run.tick;
  if (lowBlow(mark)) return locked && locked >= left / 60 ? 'lands during the lock' : 'jump over it';
  const { hero: h, tuning: { dash } } = run;
  if (h.state === 'dash') {
    if (mark.kind === 'line') {
      const guard = Math.max(0, (h.roll ? dash.guard : dashLength(h, dash)) - h.stateTick);
      return `dash protection ${guard} ticks left; a charge can still hit after them`;
    }
    const age = h.stateTick + Math.max(0, left - 1);
    if (age < dashLength(h, dash) && dashProtected(h, dash, age)) return 'dash protection at impact';
  }
  const { hero, tuning } = run, radius = tuning.hero.radius;
  let best = Infinity, hour;
  for (const h of hours) {
    const { dx, dz, length } = ways.get(h);
    for (let d = .1; d < Math.min(length, best); d += .1) {
      if (marks.some(m => !lowBlow(m) && touches(m, point(hero, dx, dz, d), radius))) continue;
      best = d;
      hour = h;
      break;
    }
  }
  if (!hour) return 'no clear walk within 8 m';
  // The walk starts after the lock, in seconds, since `do` counts seconds.
  const walk = best / gaitOf(run).speed + .1;
  const late = locked + walk > left / 60;
  const rollLeft = hero.state === 'dash' && hero.roll ? dashLength(hero, dash) - hero.stateTick : 0;
  const dashLate = Math.max(hero.dashCooldown, rollLeft) > left;
  return `${locked ? `locked ${locked.toFixed(2)} s, then ` : ''}walk ${gap(best)} (about ${walk.toFixed(1)} s) toward ${clock(hour)}${late ? ` (too late to walk: ${dashLate ? 'take it' : 'dash or take it'})` : ''}`;
}

/** The Keeper's line: the blow and its phase, the weapon in hand, the Dawn and the powers the Hollow King has left. */
export function keeperOf(run) {
  if (taviOn(run) || !arsenalOn(run)) return null;
  const { hero, story } = run, move = hero.state === 'strike' && hero.move ? hero.move : null;
  return {
    move: move?.name ?? null, phase: move ? hero.strikePhase : null, weapon: move?.weapon ?? hero.weapon ?? 'sword',
    dawn: Math.round((story.charge ?? 0) * 100), ready: dawnReady(run),
    powers: POWERS.filter(name => story.powers?.[name]), taken: POWERS.filter(name => story.powers && !story.powers[name])
  };
}

function powerText(run) {
  if (taviOn(run)) {
    const fires = firesOf(run);
    const powers = FIRE_ROW.filter((_, i) => fires.burning[i]);
    const ready = fires.ready[FIRE_ROW.indexOf('dawn')];
    const dawn = !powers.includes('dawn') ? 'Dawn unavailable' : ready ? 'Dawn 100%' : `Dawn ${Math.min(99, Math.round(fires.dawn * 100))}%`;
    return [`Tavi: ${dawn}. Powers: ${powers.join(', ') || 'none'}.`];
  }
  const k = keeperOf(run);
  if (!k) return [];
  const blow = k.move ? `${k.move} (${k.phase}), ` : '';
  const dawn = !k.powers.includes('dawn') ? 'Dawn taken' : k.ready ? 'Dawn 100%. Dawn ready: press power' : `Dawn ${k.dawn}%`;
  return [`Keeper: ${blow}${k.weapon} in hand. ${dawn}. Powers left: ${k.powers.join(', ') || 'none'}${k.taken.length ? `; taken: ${k.taken.join(', ')}` : ''}.`];
}

function storyText(run, yaw) {
  const { story, hero } = run, lines = [];
  if (story.mirrors && run.stepName === 'puzzle' && !story.solved) {
    const { points, fed } = story.beam;
    const sockets = [
      ['Mirror A', PLACES.mirrorA], ['Mirror B', PLACES.mirrorB], ['the gate eye', PLACES.eye]
    ];
    const route = points.slice(1).map((p, i) => sockets.find(([, s]) => distance(p, s) < .01)?.[0]
      ?? `a dead end (from last point toward ${clock(bearing(p.x - points[i].x, p.z - points[i].z, yaw))})`);
    lines.push(`Mirrors (strike to turn): A ${where(hero, PLACES.mirrorA, yaw)}${fed.A ? ', lit' : ''}; B ${where(hero, PLACES.mirrorB, yaw)}${fed.B ? ', lit' : ''}. Light: source -> ${route.join(' -> ') || 'stops'}.`);
  }
  if (story.chests) {
    const chests = [[story.chests.small, PLACES.chest, 'Small chest'], [story.chests.big, PLACES.bigChest, 'Large chest']];
    for (const [state, place, name] of chests) {
      if (state === 'rising' || state === 'shut' && (run.stepName !== 'grass' || distance(hero, place) <= 8)) {
        lines.push(`${name} ${state}, ${where(hero, place, yaw)}`);
      }
    }
  }
  if (Object.keys(run.gates).length) {
    const gates = Object.entries(run.gates).map(([name, state]) => `${name} ${state}`);
    lines.push(`Gates: ${gates.join(', ')}`);
  }
  return lines;
}

/** On the isle: where the feet are in height, what holds them, the cloak, and how far a fall would go now. */
function isleText(run) {
  const ground = levelOf(run);
  if (!ground.isle) return [];
  const { hero } = run, under = ground.floor(hero.x, hero.z, hero.y, run);
  const support = !under ? '' : under.id === 0 ? 'the land' : `platform ${under.id}${under.move ? ' (moving)' : ''}`;
  const fall = hero.air ? ` Falling ${Math.max(0, (hero.top ?? hero.y) - (under?.y ?? hero.y)).toFixed(1)} m so far to its support.` : '';
  const cloak = hero.cloak ? ` Cloak open ${hero.cloak} ticks, flying ${(hero.glideSpeed ?? 0).toFixed(1)} m/s, falling ${(-hero.vy).toFixed(1)} m/s.` : '';
  const where = !under ? 'over the sea' : `${hero.air ? 'above' : 'on'} ${support}`;
  return [`Height: feet at ${hero.y.toFixed(1)} m, ${where}${under ? ` at ${under.y.toFixed(1)} m` : ''}; part ${run.part}.${fall}${cloak} 9 m or less is safe, up to 18 m costs two hearts, more is the end.`];
}

export function describe(run, { yaw = 0, state = 'playing', screen = {} } = {}) {
  if (!run) return `State: ${state}`;
  const { hero, tick, pace } = run;
  const time = n => `${(n / 60).toFixed(2)} s`;
  const title = `${run.level} / ${run.stepName} | ${time(tick)} game time (tick ${tick}) | ${state}${run.status === 'down' ? ', hero down' : ''}${screen.scene ? ', ' + screen.scene + ' scene' : ''}`;
  const hearts = levelOf(run).rules.hearts ? `${hero.hearts}/${hero.maxHearts} hearts, ` : '';
  const action = hero.locked > run.tick ? 'held by a scene, cannot move or act' : hero.state === 'move' ? 'free to move' : hero.state === 'strike' ? `striking${hero.move ? ' ' + hero.move.name : ''} (${hero.strikePhase})` : hero.state;
  const dash = run.tuning.dash, left = hero.state === 'dash' ? dashLength(hero, dash) - hero.stateTick : 0;
  const guard = hero.state === 'dash' ? Math.max(0, (hero.roll ? dash.guard : dashLength(hero, dash)) - hero.stateTick) : 0;
  const roll = left > 0 ? ` ${hero.roll ? 'Roll' : 'Air dash'} ${left} ticks left, protection ${guard} ticks, planned path ${gap(dashPath(hero, dash, hero.stateTick))}.` : '';
  const heroLine = `Hero: ${hearts}${hero.air ? 'in the air' : 'on the ground'}, ${action}, body faces ${clock(bearing(hero.fx, hero.fz, yaw))} (forward walks to 12). Dash ${hero.dashCooldown ? 'in ' + time(hero.dashCooldown) : 'ready'}.${hero.immune ? ' Immune for ' + time(hero.immune) + '.' : ''}${roll} Haste ${hero.haste.toFixed(2)}.`;
  const goal = goalOf(run);
  const next = goal ? `Next: ${goal.name}, ${where(hero, goal, yaw)}. ${goal.do ?? ''}`.trimEnd() : 'Next: no active goal.';
  const lines = [title, heroLine, ...isleText(run), ...powerText(run), ...huntText(run, yaw), next];
  if (run.cards.includes('ward')) lines.push(`Ward Stone: ${hero.ward > tick ? 'ready in ' + time(hero.ward - tick) : 'ready'}.`);
  for (const heart of run.pickups) lines.push(`Heart: ${where(hero, heart, yaw)}, fades in ${time(Math.max(0, heart.until - tick))}.`);
  if (pace !== 1) lines.push(`Slow time: ${Math.round(pace * 100)}% speed. Warning times below use game ticks.`);
  if (run.freeze) lines.push(`Hit stop: ${run.freeze} frames before game ticks resume.`);
  const ways = new Map(hours.map(h => [h, freeWay(run, yaw, h)]));
  const marks = run.marks.filter(m => !m.done).flatMap(m => {
    const tusker = m.kind === 'line' && run.enemies.find(e => e.id === m.enemyId && e.type === 'tusker' && e.state === 'strike');
    // The part behind the tusker has already passed.
    if (tusker?.castHit) return [];               // a charge hits once
    if (tusker) return [{ ...m, x: tusker.x, z: tusker.z, length: Math.max(0, m.length - tusker.chargeTravel), charging: true }];
    return m.due >= tick ? [m] : [];
  }).sort((a, b) => a.due - b.due || a.id - b.id);
  if (run.stepName === 'colossus') {
    lines.push('Life: ' + Math.round(run.story.life * 100) + '%.');
    const guardian = run.story.guardian;
    if (guardian.arm) lines.push('Fallen arm (solid): ' + where(hero, guardian.arm, yaw));
    if (guardian.holes?.length) lines.push('Pavement cracks: ' + guardian.holes.length + '.');
    for (const block of run.projectiles.filter(p => p.kind === 'block')) lines.push(
      'Block #' + block.id + ': ' + where(hero, block, yaw) + ', ' + gap(block.y) + ' high, ' + (block.returning ? 'returning' : 'landing in ' + time(block.born + block.flight - tick)));
  }
  const enemies = run.enemies.filter(e => e.state !== 'dead').sort((a, b) => distance(hero, a) - distance(hero, b) || a.id - b.id);
  const foes = enemies.map(e => {
    const warnings = marks.filter(m => m.enemyId === e.id).map(m => {
      const inside = touches(m, hero, run.tuning.hero.radius);
      const shape = m.kind === 'sector' ? 'fan' : m.kind === 'ring' ? 'ring ' + gap(m.inner) + '–' + gap(m.r) : m.kind;
      const at = e.type === 'blob' ? 'where it lands' : 'at';
      const when = m.charging ? 'charging now' : `lands in ${time(m.due - tick)}`;
      return `${shape} ${at} ${where(hero, m, yaw)} ${when}: ${inside ? 'YOU ARE IN IT; ' + escape(run, m, yaw, ways, marks) : 'you are outside'}`;
    });
    const reach = distance(hero, e) <= run.tuning.sword.reach + e.radius ? ', in sword reach' : '';
    // A guardian keeps the name of its last move after it: it is named only while it winds up, and an opening says
    // how long it lasts, so a player does not read an old opening into the next blow.
    const named = e.guardian ? e.state === 'tell' : (e.ring === undefined ? e.move : ['tell', 'strike'].includes(e.state)) || e.state === 'tell';
    const lasts = e.guardian && ['open', 'stun', 'recover'].includes(e.state) && e.stateTicks ? ` for ${time(Math.max(0, e.stateTicks - e.stateTick))}` : '';
    return `#${e.id} ${e.type}, ${where(hero, e, yaw)}${reach}, ${e.hp} HP, ${blindWord(e) ?? (e.circling && e.state === 'move' ? 'circling you' : behavior[e.state] ?? e.state)}${lasts}${named ? ' (' + (moves[e.move ?? e.type] ?? e.move ?? e.type) + ')' : ''}${warnings.length ? ' - ' + warnings.join(' | ') : ''}`;
  });
  const paths = [...ways].map(([h, w]) => `${clock(h).replace(" o'clock", '')} ${gap(w.length)}${w.length < 8 ? ' to ' + w.reason : '+'}`);
  const story = storyText(run, yaw);
  const shown = ['Screen:', ...[screen.spoken, screen.headings, screen.hints, screen.buttons, screen.boss].flat().filter(Boolean)];
  const available = Math.max(1, 25 - lines.length - 1 - story.length - shown.length);
  if (foes.length > available) {
    lines.push(...foes.slice(0, available - 1), `${foes.length - available + 1} more enemies. Use state enemies for details.`);
  } else lines.push(...foes.length ? foes : ['No enemies.']);
  return [...lines, `Ways to walk (clock): ${paths.join(', ')}`, ...story, ...shown].join('\n');
}

/** The King's hand in the hunt (src/hunt.js), as one sees it: where it is, how high, what it does; and the circle. */
function huntText(run, yaw) {
  const h = run.hunt;
  if (!h) return run.tale?.hunt === 'pending' ? ['The hunt is owed: it begins on the way back from the second fire.'] : [];
  const hand = h.hand, hero = run.hero;
  const does = { dark: 'noon goes dark, it comes down out of the eye of the storm', take: 'it tears up a thing ahead of you', stalk: 'it follows you',
    lift: 'it rises', rise: 'it rises out of the smoke behind you', reach: 'its fingers burn: it is coming down on you (turn or roll)',
    stuck: 'its fingers are in the ground', snag: 'it is held by what you broke', recoil: 'it draws back, burnt', beat: 'it strikes you down out of the air',
    burn: 'its fingers burn away at the edge of the light' }[h.phase] ?? h.phase;
  const c = { x: 0, z: -180 };
  return [`The hand: ${where(hero, hand, yaw)}, ${hand.h.toFixed(0)} m up; ${does}.`, `The circle of light: ${where(hero, c, yaw)}.`];
}
