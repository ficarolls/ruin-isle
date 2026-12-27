// The cave as a player goes it (isle-cave), for the bots: from the Hearth's east road up the trail, through the bore
// and the gallery, down to the hammer, the cracked stone, the tunnel, the beam (prism A twice, the ford, prism B, the
// second ford, the dull crystal), the seal, into the antechamber and the Listener's hall. With the spear only, and the
// hammer once won. Foes that hunt it are fought by the careful bot's own way; the blind that only roost, lurk or search
// it walks past.
import { whole } from '../toys.js';
import { HAMMER, TRAIL } from '../levels/isle/cave/land.js';
import { BEAM, HAMMER_TRY } from '../levels/isle/cave/toys.js';
import { facingOf } from '../levels/isle/cave/script.js';
import { BOTS } from './bots.js';

const IN = [[44, -196], [56, -201], [68, -209.5], ...TRAIL.map(([x, z]) => [x, z]), [128, -214], [150, -214], [168, -214], [176, -221], [176, -233.5]];
const TUNNEL = [[160.5, -245.2], [154.5, -248.8], [149.4, -254.6], [149.2, -258.2]];
const FORD = [[150, -263], [150, -268], [150, -272], [150, -274.4]];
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
