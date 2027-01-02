import { consent, beat } from '../levels/summit/choice.js';
import { byFoot } from '../levels/summit/route.js';

export function summitWalker(run, memory, fight) {
  if (run.status !== 'play' || run.tale.over) return {};
  const step = beat(run);
  if (!step) return byFoot(run) ? { power: true } : { z: -1 };
  if (step === 'camp') return consent(run) ? { power: true } : { z: -1, run: true };
  if (['king', 'halden', 'wave1', 'wave2', 'ascent'].includes(step)) {
    if (run.enemies.some(e => e.hp > 0)) return fight(run, memory);
    // Without Dorn the two open aisles lead round the broken masonry.
    if (step === 'wave2' && run.story.assists.watcher && run.friends.dorn !== 'helped' && run.hero.z > 19.6) {
      const x = (run.hero.x < 0 ? -2.8 : 2.8) - run.hero.x;
      return { x: Math.max(-1, Math.min(1, x)), z: Math.abs(x) > .45 ? 0 : -1, run: true };
    }
    const x = Math.max(-1, Math.min(1, -run.hero.x));
    return { x, z: Math.abs(run.hero.x) > 2 ? 0 : -1, run: true };
  }
  const b = run.buffer;
  return b.armed || b.holdTicks ? { power: !!b.armed, powerHeld: true } : {};
}
