import { boards, backAt } from './bridge.js';
import { king } from './king.js';
import { teacher } from './teacher.js';
import { fight, gates, intercept, setup } from './combat.js';
import { doors, makeIsle, wall } from '../isle/make.js';
import { warning, consent, advance } from './choice.js';

const slab = (x, w, z0, z1, y = 0) => ({ x, w, z0, z1, y });
export const slabs = [
  slab(0, 18, 88, 113), slab(2, 12, 82, 88), slab(0, 8, 74, 76), slab(0, 8, 15, 74),
  slab(0, 30, -15, 15),
  ...Array.from({ length: 36 }, (_, i) => slab(0, 10, -16 - i, -15 - i, (i + 1) / 2)),
  slab(0, 26, -65, -51, 18)
];
export const rails = [-1, 1].flatMap(side => [[15, 34], [40, 58], [64, 74]].map(([a, b]) =>
  wall(side * 4 - .16, side * 4 + .16, a, b, { low: 0, high: 1, name: 'parapet' })));
export function land(x, z) {
  let y = null;
  for (const s of slabs) if (Math.abs(x - s.x) <= s.w / 2 && z >= s.z0 && z <= s.z1) y = Math.max(y ?? -1, s.y);
  return y;
}
export const seats = ['odd', 'pip', 'dorn', 'mirel'].map((name, i) => ({ name, x: -6 + i * 1.6, z: 96 }));
const script = {
  setup, story: () => ({ n: 0, met: [], nib: false, introduced: false, offer: 0 }),
  steps: ['camp'],
  acts: run => warning(run),
  actWord: run => consent(run) ? 'Cross' : warning(run) ? 'Wait' : null,
  solids(run) {
    return run.stepName === 'camp' ? [wall(-12, 12, 86, 88, { low: -1, high: 30, name: 'threshold' })] : gates(run);
  },
  update(run, events) {
    if (run.stepName !== 'camp') return fight(run, events, land);
    if (run.status !== 'play') return;
    const { hero, story } = run;
    if (hero.z >= 111 && !hero.air) { run.crossing = 'back'; return; }
    if (!run.tale.mended) return;
    const friends = seats.filter(p => run.friends[p.name] === 'helped');
    const say = line => events.push({ type: 'say', line, always: true });
    if (!friends.length && !story.met.length) { say('bridgeAlone'); story.met.push('alone'); }
    for (const p of friends) if (!story.met.includes(p.name) && Math.hypot(hero.x - p.x, hero.z - p.z) < 2) {
      say('bridge' + p.name[0].toUpperCase() + p.name.slice(1));
      story.met.push(p.name);
      break;
    }
    if (!story.introduced && hero.z < 99) { story.introduced = true; say('bridgeMe'); }
    if (!warning(run)) { story.notice = 0; story.released = false; return; }
    if (run.act === run.tick && consent(run) && doors.enterTemple(run, events)) {
      advance(run, 'wave1', events);
      setup(run, events);
      return;
    }
    story.notice = (story.notice ?? 0) + 1;
    story.released = !run.buttons.power && !run.buttons.powerHeld;
  }
};

const part = { name: 'summit', guardians: [king, teacher], script, land, boards, backAt, edges: rails, bounds: { x0: -15, x1: 15, z0: -65, z1: 113 },
  anchor: { x: 0, z: 108, y: 0, fx: 0, fz: -1 } };
export const summit = makeIsle({ name: 'summit', parts: [part], first: 'summit', extra: { intercept } });
