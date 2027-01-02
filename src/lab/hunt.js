// Players of the hunt (isle-hunt), for its tests and the fights tool: each runs the place's way to the circle and reacts
// to what is seen, the reach of the hand (its rise and burning fingers), never to the rules' inner numbers.
//   runner: runs the way fast and never turns aside;  walker: runs it and rolls aside on the reach;
//   plain: runs the way at a walk's pace (5.5 m/s, no fast run) and never turns aside;  idle: stands;  clumsy: rolls aside on every other reach, late on the rest;
//   cutter: runs like the runner, and as he passes the woodcutter's frame turns to its post, cuts the rope, runs on.
import { HUNT_FROM } from '../hunt.js';
import { HUNT_THINGS } from '../levels/isle/hunt-things.js';

const ROPE = HUNT_THINGS.find(t => t.kind === 'rope');

export function huntBot(style) {
  const memory = { next: 0, rolled: -1, at: null, try: null };
  return run => {
    if (style === 'idle' || !run.tale || run.status !== 'play') return { x: 0, z: 0 };
    const way = HUNT_FROM[run.tale.huntFrom]?.way, hero = run.hero, h = run.hunt;
    if (!way) return { x: 0, z: 0 };
    // The next point of the way: past each one he comes near; after a catch, the nearest again.
    if (h && memory.try !== h.tries) {
      memory.try = h.tries;
      let near = Infinity;
      way.forEach(([x, z], i) => { const d = Math.hypot(x - hero.x, z - hero.z); if (d < near) { near = d; memory.at = i; } });
    }
    memory.at ??= 0;
    while (memory.at < way.length - 1 && Math.hypot(way[memory.at][0] - hero.x, way[memory.at][1] - hero.z) < 3) memory.at++;
    const [tx, tz] = way[memory.at];
    const dx = tx - hero.x, dz = tz - hero.z, d = Math.hypot(dx, dz) || 1;
    const go = { x: dx / d, z: dz / d, run: style !== 'plain' };
    // The cutter: by the post, once, a blow at the rope (facing it), then on.
    if (style === 'cutter' && !memory.cut && Math.hypot(ROPE.x - hero.x, ROPE.z - hero.z) < 2.4) {
      const px = ROPE.x - hero.x, pz = ROPE.z - hero.z, p = Math.hypot(px, pz) || 1;
      memory.cutAt ??= run.tick;
      if (run.tick - memory.cutAt > 20) memory.cut = true;
      return { x: px / p * .2, z: pz / p * .2, strike: run.tick - memory.cutAt === 4 };
    }
    // The reach is seen: the hand rises over him and its fingers burn. A dodger rolls aside as it comes down.
    if (h?.phase === 'reach' && h.t >= 20 && memory.rolled !== h.tick - h.t) {
      const dodge = style === 'walker' || style === 'clumsy' && (h.tries + memory.next++) % 2 === 0;
      if (dodge) {
        memory.rolled = h.tick - h.t;
        return { x: -go.z, z: go.x, dash: true, run: true };
      }
    }
    return go;
  };
}
