// The forest as a player goes it (isle-forest), for the bots: from the Hearth up the road, the riddle (cut the moss,
// wait for the fire to cross the pool on the dead tree), over the brook to the burning tree, the flame, through the
// thicket to the glade, the four torches from Old Antler's back, the three roots in his first part, then the fight as
// any other (the bot's own), and the bowl on his back. It reads what is seen: places, the board's pose, the marks.
import { distance } from '../enemies.js';
import { whole } from '../toys.js';
import { RIDDLE } from '../levels/isle/forest/toys.js';
import { EMBER, GLADE } from '../levels/isle/forest/land.js';
import { ROOTS, STATIONS, TORCHES, onBoard, points } from '../levels/isle/forest/antler.js';
import { PLACES, sample } from '../levels/isle/forest/antlerPath.js';

const HEARTH_WAY = [[-20, -176], [-46, -200], [-72, -214]];
const ROAD = [[-90, -217], [-108, -220], [-122, -222], [-112, -213], [-114, -204], [-127, -203.5]];
const OVER = [[-138, -190], [-142, -190], [-147, -190], [-152, -193], [-157, -199]];
const TO_GLADE = [[-164, -195], [-167, -188], [-167, -198], [-168, -210], [-171, -217], [-170, -224], [-182, -232]];

/** The next point of a way not yet reached (within `near`), kept in memory under `key`. */
function along(memory, key, way, hero, near = 1.4) {
  let i = memory[key] ?? 0;
  while (i < way.length && Math.hypot(way[i][0] - hero.x, way[i][1] - hero.z) < near) i++;
  memory[key] = i;
  return i < way.length ? way[i] : null;
}
const toward = (hero, [x, z], speed = 1) => {
  const dx = x - hero.x, dz = z - hero.z, d = Math.hypot(dx, dz) || 1;
  return { x: dx / d * speed, z: dz / d * speed };
};
/** Stand at `spot`, face `at`, strike once each time the blade is free. */
function strikeFrom(run, memory, spot, at) {
  const { hero } = run;
  if (Math.hypot(spot[0] - hero.x, spot[1] - hero.z) > .45) return toward(hero, spot, .8);
  const dx = at[0] - hero.x, dz = at[1] - hero.z, d = Math.hypot(dx, dz) || 1;
  const free = hero.state === 'move' && !run.buttons.strike && run.tick - (memory.struck ?? -99) > 24;
  if (free) memory.struck = run.tick;
  return { x: dx / d * .05, z: dz / d * .05, strike: free };
}

/** Whether the next violet mark on the hero is a low one a jump clears, landing soon. */
function jumpOver(run) {
  const { hero } = run;
  return run.marks.some(m => m.jump && !m.done && m.due - run.tick <= 8 && m.due - run.tick >= 3 && Math.hypot(m.x - hero.x, m.z - hero.z) < (m.r || m.length || 6) + 1);
}

/**
 * The forest's order for this tick, or null when the bot's own way (its fight, its walk) is right. `style` is the
 * bot's ('careful' for the walker).
 */
export function forestOrder(run, memory, style = 'careful', walks = true) {
  if (run.level !== 'isle' || run.status !== 'play') return null;
  const { hero } = run;
  if (run.part === 'hearth') {
    const next = along(memory, 'hearth', HEARTH_WAY, hero, 2);
    return toward(hero, next ?? ROAD[0]);
  }
  if (run.part !== 'forest') return null;
  // Out of a fire first: away from the burning cells round him (a person sees the flames).
  const burning = (run.world?.cells.burning ?? []).filter(b => Math.hypot((b.i + .5) * 2 - hero.x, (b.j + .5) * 2 - hero.z) < 3.2);
  if (burning.length && !hero.air && hero.on !== 'antler') {
    const cx = burning.reduce((t, b) => t + (b.i + .5) * 2, 0) / burning.length, cz = burning.reduce((t, b) => t + (b.j + .5) * 2, 0) / burning.length;
    const dx = hero.x - cx, dz = hero.z - cz, d = Math.hypot(dx, dz) || 1;
    return { x: dx / d, z: dz / d };
  }
  const s = run.story, a = s.antler;
  const antler = run.enemies.find(e => e.guard === 'antler');
  // His first part: on his back, the roots; a low blow jumped.
  // A masher does not think of roots: it strikes where it stands (the bot's own way).
  if (antler && antler.part === 0 && a.mode === 'fight' && style !== 'masher') {
    const sm = sample(a.clip, (run.tick - a.since) / 60), pts = points(a, sm), c = s.board.pose;
    if (hero.on !== 'antler') {
      // Fallen off: to the mushroom under his left flank, which throws one back up.
      const st = STATIONS.reduce((b, x) => Math.hypot(x.root.x - antler.x, x.root.z - antler.z) < Math.hypot(b.root.x - antler.x, b.root.z - antler.z) ? x : b);
      return toward(hero, [st.mushroom.x, st.mushroom.z]);
    }
    if ((style === 'careful' || style === 'skilled') && jumpOver(run)) return { jump: !hero.air };
    const name = ROOTS.find(r => s.roots[r] < 3);
    if (!name) return {};
    const p = pts.roots[name], dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz) || 1;
    // A borrowed flame from a lit torch if the blade is cold.
    if (!run.powers.flame && !(hero.litUntil > run.tick)) {
      const t = pts.torches.FL, tx = c.x - t.x, tz = c.z - t.z, td = Math.hypot(tx, tz) || 1;
      return strikeFrom(run, memory, [t.x + tx / td * 1.5, t.z + tz / td * 1.5], [t.x, t.z]);
    }
    return strikeFrom(run, memory, [p.x + dx / d * 1.3, p.z + dz / d * 1.3], [p.x, p.z]);
  }
  if (!walks || run.enemies.some(e => e.hp > 0 && e.state !== 'dead' && !e.pretends && distance(e, hero) < 12)) return null;
  // The way in.
  if (!s.ring && s.flame === 'waiting') {
    const next = along(memory, 'road', ROAD, hero);
    if (next) return toward(hero, next);
    const moss = RIDDLE.moss.find(m => whole(run, m));
    if (moss) return strikeFrom(run, memory, [moss.x, moss.z - 2.4], [moss.x, moss.z]);
    // Wait out of the fire while it crosses the pool on the dead tree.
    return toward(hero, [-130, -196], Math.hypot(-130 - hero.x, -196 - hero.z) > .6 ? 1 : 0);
  }
  if (s.flame === 'waiting') {
    const next = along(memory, 'over', OVER, hero);
    return next ? toward(hero, next) : toward(hero, [EMBER.x + 1.5, EMBER.z]);
  }
  if (s.flame === 'scene') return {};
  if (a.mode === 'sleep') {
    const next = along(memory, 'glade', TO_GLADE, hero, 2);
    if (next) return toward(hero, next);
    const sm = sample(a.clip, (run.tick - a.since) / 60), pts = points(a, sm), c = s.board.pose;
    const i = s.torches.findIndex(lit => !lit);
    if (i < 0) return toward(hero, [c.x, c.z]);
    const t = pts.torches[TORCHES[i]], dx = c.x - t.x, dz = c.z - t.z, d = Math.hypot(dx, dz) || 1;
    return strikeFrom(run, memory, [t.x + dx / d * 1.6, t.z + dz / d * 1.6], [t.x, t.z]);
  }
  if (a.mode === 'wake' || a.mode === 'healed' || a.mode === 'home' || a.mode === 'lying') return {};
  if (a.mode === 'rest' && !run.lit?.includes('forest')) {
    const bowl = onBoard(a.root, sample('Rest', 0), PLACES.bowl);
    if (Math.hypot(bowl.x - hero.x, bowl.z - hero.z) > 1.2) return toward(hero, [bowl.x, bowl.z], .8);
    return { power: run.tick % 20 === 0, powerHeld: run.tick % 20 < 10 };
  }
  void GLADE;
  return null;
}
