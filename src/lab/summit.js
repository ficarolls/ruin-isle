import { consent, beat } from '../levels/summit/choice.js';
import { byFoot } from '../levels/summit/route.js';

export function summitWalker(run, memory, fight) {
  if (run.status !== 'play' || run.tale.over) return {};
  const step = beat(run);
  if (!step) return byFoot(run) ? { power: true } : { z: -1 };
  if (step === 'camp') return consent(run) ? { power: true } : { z: -1, run: true };
  if (['king', 'halden', 'wave1', 'wave2', 'ascent'].includes(step)) {
    if (run.enemies.some(e => e.hp > 0)) return fight(run, memory);
    const x = Math.max(-1, Math.min(1, -run.hero.x));
    return { x, z: Math.abs(run.hero.x) > 2 ? 0 : -1, run: true };
  }
  const b = run.buffer;
  return b.armed || b.holdTicks ? { power: !!b.armed, powerHeld: true } : {};
}
