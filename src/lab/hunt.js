// Players of the hunt (isle-hunt), for its tests and the fights tool: each runs the place's way to the circle and reacts
// to what is seen, the reach of the hand (its rise and burning fingers), never to the rules' inner numbers.
//   runner: runs the way fast and never turns aside;  walker: runs it and rolls aside on the reach;
//   idle: stands;  clumsy: rolls aside on every other reach, late on the rest.
import { HUNT_FROM } from '../hunt.js';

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
    const go = { x: dx / d, z: dz / d, run: true };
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
