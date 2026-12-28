// The cave as a player goes it (isle-cave), for the bots: from the Hearth's east road up the trail, through the bore
// and the gallery, down to the hammer, the cracked stone, the tunnel, the beam (prism A twice, the ford, prism B, the
// second ford, the dull crystal), the seal, into the antechamber and the Listener's hall. With the spear only, and the
// hammer once won. Foes that hunt it are fought by the careful bot's own way; the blind that only roost, lurk or search
// it walks past.
import { NOISE } from '../levels/isle/cave/noise.js';
import { clearRay } from '../enemies.js';
import { stage } from '../arsenal.js';
import { whole } from '../toys.js';
import { BOWL, HALL, HAMMER, TRAIL } from '../levels/isle/cave/land.js';
import { BEAM, BELLS, HAMMER_TRY } from '../levels/isle/cave/toys.js';
import { LAST, ICE } from '../levels/isle/cave/vault.js';
import { facingOf } from '../levels/isle/cave/script.js';
import { BOTS } from './bots.js';

const IN = [[44, -196], [56, -201], [68, -209.5], ...TRAIL.map(([x, z]) => [x, z]), [128, -214], [150, -214], [168, -214], [176, -221], [176, -233.5]];
const TUNNEL = [[160.5, -245.2], [154.5, -248.8], [149.4, -254.6], [149.2, -258.2]];
// Round prism A by its east side: straight from its strike spot the hero walks into it and stays (a live run did).
const FORD = [[151.7, -259.4], [151.2, -261.6], [150, -263], [150, -268], [150, -272], [150, -274.4]];
const ROUND_B = [[152.6, -276.4], [151, -280.2], [150, -283], [146, -286.2]];
const IN_HALL = [[137, -289.4], [136, -293], [136, -298], [131, -305]];

const at = (hero, [x, z], near = .6) => Math.hypot(x - hero.x, z - hero.z) < near;
const toward = (hero, [x, z]) => { const dx = x - hero.x, dz = z - hero.z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, z: dz / d }; };
/** The next point of a way not yet reached, kept in memory under `key`. */
function along(memory, key, way, hero, near = 1) {
  let i = memory[key] ?? 0;
  while (i < way.length && Math.hypot(way[i][0] - hero.x, way[i][1] - hero.z) < near) i++;
  memory[key] = i;
  return i < way.length ? way[i] : null;
}
/** Stand at `spot`, face `thing`, strike once each time the blade is free (a fresh press, 30 ticks apart). */
function strikeAt(run, memory, spot, thing) {
  const { hero } = run;
  if (!at(hero, spot, .4)) return toward(hero, spot);
  const face = toward(hero, [thing.x, thing.z]);
  const free = hero.state === 'move' && run.tick - (memory.struck ?? -99) > 30;
  if (free) memory.struck = run.tick;
  return { x: face.x * .05, z: face.z * .05, strike: free };
}

/** Whether a foe hunts him now: a blind one that heard him, a soldier near, any blow under way. */
const hunted = run => run.enemies.some(e => e.hp > 0 && Math.hypot(e.x - run.hero.x, e.z - run.hero.z) < 9 &&
  (e.impact != null || e.state === 'tell' || e.type === 'soldier' || e.ears?.at && e.ears.by === 'hero'));

/** The cave's own order for a bot, or null where it fights as it would anywhere. */
export function caveOrder(run, memory) {
  if (run.level !== 'isle' || run.status !== 'play' || !['hearth', 'cave'].includes(run.part)) return null;
  if (hunted(run)) return null;
  const { hero } = run, s = run.part === 'cave' ? run.story : null;
  // In: the Hearth's road, the trail, the bore, the gallery, down to the hammer.
  if (!run.powers?.hammer) {
    if (s?.hammer === 'scene') return {};
    const next = along(memory, 'in', IN, hero);
    return toward(hero, next ?? [HAMMER.x, HAMMER.z]);
  }
  if (whole(run, HAMMER_TRY.stone)) return strikeAt(run, memory, [166.1, -241.1], HAMMER_TRY.stone);
  const tunnel = along(memory, 'tunnel', TUNNEL, hero);
  if (tunnel) return toward(hero, tunnel);
  if (facingOf(run, BEAM.a) !== 0) return strikeAt(run, memory, [150, -258.4], BEAM.a);
  const ford = along(memory, 'ford', FORD, hero, .8);
  if (ford) return toward(hero, ford);
  if (facingOf(run, BEAM.b) !== 315) return strikeAt(run, memory, [150, -274.4], BEAM.b);
  const round = along(memory, 'roundB', ROUND_B, hero, .8);
  if (round) return toward(hero, round);
  if (whole(run, BEAM.d)) return strikeAt(run, memory, [141.9, -286.3], BEAM.d);
  if (!run.gates?.seal) return {};
  const hall = along(memory, 'hall', IN_HALL, hero, .8);
  return hall ? toward(hero, hall) : {};
}

/** The cave's walker: the cave's own order, and where it is hunted the careful bot's fight. */
export function caveWalker(run, memory) {
  if (run.part === 'cave' && run.story.listener?.mode === 'healed') {
    return gap(run.hero, BOWL) > 2 ? toward(run.hero, [BOWL.x, BOWL.z]) : { power: true, powerHeld: true };
  }
  if (run.part === 'cave' && run.story.listener?.shut) return BOTS.careful(run, memory);
  const own = caveOrder(run, memory);
  if (own) {
    const { x = 0, z = 0, strike = false } = own;
    return { x, z, strike, dash: false, jump: false, run: false };
  }
  const fight = BOTS.careful(run, memory);
  // The careful bot strikes only an opening. A blind foe kept from its blow (on a ford no blow of it leaves a way out)
  // stands by him and never opens: when the bot has stood a second, he strikes the nearest in reach, as anyone would.
  const idle = !fight.x && !fight.z && !fight.strike && !fight.dash && !fight.jump;
  memory.idle = idle && run.hero.state === 'move' ? (memory.idle ?? 0) + 1 : 0;
  const near = memory.idle > 60 && run.marks.every(m => m.done) && run.enemies
    .filter(e => e.hp > 0 && !e.airy && e.impact == null && Math.hypot(e.x - run.hero.x, e.z - run.hero.z) < 2)
    .sort((a, b) => Math.hypot(a.x - run.hero.x, a.z - run.hero.z) - Math.hypot(b.x - run.hero.x, b.z - run.hero.z))[0];
  if (!near) return fight;
  const face = toward(run.hero, [near.x, near.z]), free = run.tick - (memory.struck ?? -99) > 30;
  if (free) memory.struck = run.tick;
  return { ...fight, x: face.x * .05, z: face.z * .05, strike: free };
}

// ---------------------------------------------------------------- the Listener, as a person learns her

/** The quiet pockets of her hall: between two columns, on the columns' circle, where her side passes a metre off (not
 *  the one at 296°: her spoke between the rings runs through it). */
const POCKETS = [56, 116, 176, 236, 356].map(deg => [HALL.x + Math.cos(deg * Math.PI / 180) * 9.5, HALL.z + Math.sin(deg * Math.PI / 180) * 9.5]);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Where one stands to strike a bell: beside its column on the columns' circle, out of both her rings, on his side. */
function bellStand(b, hero) {
  const a = Math.atan2(b.z - HALL.z, b.x - HALL.x), h = Math.atan2(hero.z - HALL.z, hero.x - HALL.x);
  const side = Math.sin(h - a) >= 0 ? 1 : -1, s = a + side * 2 / 9.5;
  return [HALL.x + Math.cos(s) * 9.5, HALL.z + Math.sin(s) * 9.5];
}

/**
 * Her fight as a careful person plays it, once he knows she only hears: quiet in a pocket; a bell struck aside (or a
 * swing at nothing) and quietly away; at her while she stands open, from behind; her blows met as the careful bot meets
 * any (null: the bot's own fight). A masher and the idle do not learn her.
 */
export function listenerOrder(run, memory, style) {
  if (run.level !== 'isle' || run.part !== 'cave' || run.status !== 'play' || ['masher', 'idle'].includes(style)) return null;
  const e = run.enemies.find(f => f.guard === 'listener' && f.hp > 0 && f.state !== 'awake');
  if (!e) return null;
  const { hero } = run;
  if (run.marks.some(m => m.enemyId === e.id && !m.done)) return null;
  const L = memory.listener ??= { lured: -1e9, bell: null };
  // Once she has reared, stay within striking distance. Slip to a flank instead of
  // walking into her tail, where her long body keeps a sword out of reach.
  const practiced = e.part > 0 && style === 'careful';
  // After the second blow, stay on the safe side until the pillar lands.
  if (practiced && run.story.vault?.loose.some(m => m.what === 'column')) return {};
  if (practiced && run.story.vault?.standing && gap(hero, LAST) < 5 && gap(e, LAST) > 4) {
    const face = toward(hero, [LAST.x, LAST.z]);
    if (gap(hero, LAST) > 2.1) return face;
    // The last blow drops the pillar away from Tavi. Circle its base until
    // she is on the far side, so the fall can catch her.
    if (run.story.vault.hits && gap(e, LAST) <= 14) {
      const a = Math.atan2(hero.z - LAST.z, hero.x - LAST.x);
      const turn = Math.atan2(LAST.z - e.z, LAST.x - e.x) - a;
      const delta = Math.atan2(Math.sin(turn), Math.cos(turn));
      if (Math.abs(delta) > .15) {
        const next = a + Math.sign(delta) * Math.min(.8, Math.abs(delta));
        return toward(hero, [LAST.x + 1.8 * Math.cos(next), LAST.z + 1.8 * Math.sin(next)]);
      }
    }
    const free = hero.state === 'move' && run.tick - (memory.struck ?? -99) > 30;
    if (free) memory.struck = run.tick;
    return { x: face.x * .05, z: face.z * .05, strike: free };
  }
  // Open (her back turned at a smashed bell, after a miss, tired, on her knee): at her, from behind, and strike.
  if (['open', 'stun'].includes(e.state)) {
    const reach = e.radius + (practiced ? run.tuning.tavi.reach[stage(run)] - .08 : 1.6);
    if (practiced && (gap(hero, e) > reach || !clearRay(run, hero, e))) {
      // On reaching the base of a pillar, step around it on the side already closest
      // to the open flank. Holding forward against the stone wastes the whole opening.
      for (const { column } of BELLS) {
        const d = gap(hero, column);
        if (d > column.r + run.tuning.hero.radius + .25) continue;
        const nx = (column.x - hero.x) / d, nz = (column.z - hero.z) / d;
        const dx = e.x - hero.x, dz = e.z - hero.z;
        if (dx * nx + dz * nz <= 0 || Math.abs(dx * nz - dz * nx) > .85 * gap(hero, e)) continue;
        const side = Math.sign(dx * nz - dz * nx) || 1;
        return { x: side * nz, z: -side * nx };
      }
      const side = Math.sign((hero.x - e.x) * e.fz - (hero.z - e.z) * e.fx) || 1;
      // Sprint while she is down, easing off in time for a standing blow.
      return { ...toward(hero, [e.x + side * e.fz * 2, e.z - side * e.fx * 2]), run: gap(hero, e) > reach + 1.5 };
    }
    if (gap(hero, e) > reach) return toward(hero, [e.x - e.fx * (e.radius + .9), e.z - e.fz * (e.radius + .9)]);
    const face = toward(hero, [e.x, e.z]);
    // Tap again as the blade comes back. Waiting for a standing pose starts
    // another first cut and never reaches the spear or hammer in the chain.
    const follow = practiced && hero.state === 'strike' && hero.strikePhase === 'recovery' && !run.buffer.strike;
    const free = (hero.state === 'move' || follow) && run.tick - (memory.struck ?? -99) > (practiced ? 12 : 24);
    if (free) memory.struck = run.tick;
    L.lured = -1e9;
    return { x: face.x * .05, z: face.z * .05, strike: free };
  }
  // A lure made: quietly into the pocket farthest from where it rang, and wait there.
  const pocketFrom = from => POCKETS.reduce((b, p) => gap({ x: p[0], z: p[1] }, from) > gap({ x: b[0], z: b[1] }, from) && gap({ x: p[0], z: p[1] }, e) > 5 ? p : b, POCKETS[0]);
  if (run.tick - L.lured < (practiced ? 150 : 300)) {
    const p = L.pocket ??= pocketFrom(L.at ?? hero);
    // There: quiet until she has struck where it rang (and stands open) or has given it up.
    return at(hero, p, .5) ? {} : toward(hero, p);
  }
  // A new lure: the nearest whole bell far from her, else a swing at nothing where he stands.
  let bells = BELLS.filter(b => whole(run, b) && gap(b, e) > 7);
  if (practiced && bells.some(b => ICE.includes(b))) {
    bells = bells.filter(b => ICE.includes(b));
  }
  const bell = bells.sort((a, b) => gap(a, hero) - gap(b, hero))[0];
  if (bell) {
    const stand = L.stand ??= bellStand(bell, hero);
    if (!at(hero, stand, .4)) return toward(hero, stand);
    const face = toward(hero, [bell.x, bell.z]);
    Object.assign(L, { lured: run.tick, at: { x: bell.x, z: bell.z }, pocket: null, stand: null });
    return { x: face.x * .05, z: face.z * .05, strike: true };
  }
  // No bell left: a swing at nothing where she hears it (a swing carries 7 m), far enough that her answer is a charge,
  // then quietly aside before it lands.
  const g = gap(hero, e);
  // The sword sounds on contact. Leave a metre for both steps during the wind-up.
  if (g > (practiced ? NOISE.swing - 1 : 6.8)) return toward(hero, [e.x, e.z]);
  if (g < 5.2) {
    const p = pocketFrom(e);
    return at(hero, p, .5) ? {} : toward(hero, p);
  }
  const aside = POCKETS.filter(p => gap({ x: p[0], z: p[1] }, hero) > 4 && gap({ x: p[0], z: p[1] }, e) > 4)
    .sort((a, b) => gap({ x: a[0], z: a[1] }, hero) - gap({ x: b[0], z: b[1] }, hero))[0];
  Object.assign(L, { lured: run.tick, at: { x: hero.x, z: hero.z }, pocket: aside ?? null });
  return { x: 0, z: 0, strike: true };
}
