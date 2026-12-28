// M4. The light in the King's ribs cannot go out. The hand drawn and
// the one the sword can reach are the same, even on the last tick.
import { touches } from '../../../enemies.js';
import { beginMemory, finishMemory } from './memory.js';
import { TERRACE, TOWARD } from './place.js';

const SECOND = 60, CALL = 40 * SECOND, END = 50 * SECOND, REACH = 6 * SECOND;
const angles = [0, 2, -1, 1, -2, 3].map(i => Math.atan2(TOWARD.x, TOWARD.z) + i * Math.PI / 3);
function clearInput(run) {
  run.buffer = { strike: false, dash: false, jump: 0, power: false };
  Object.assign(run.hero, { press: null, pending: false, chain: null, move: null, on: 0, haste: 0, ramp: 0 });
}

// The Keeper has lost all four powers. Like the pupil, he can only use
// the sword. The stage supplies his present-day face and stature.
const story = () => ({
  n: 4, young: true, powers: { fire: false, hammer: false, spear: false, dawn: false },
  age: 0, skip: 0, light: 1, flash: -60, struck: -1
});

export function hand(s) {
  const t = s.age - 2 * SECOND, i = Math.floor(t / REACH);
  if (i < 0 || i >= angles.length) return null;
  const a = angles[i], tick = t % REACH;
  const away = s.struck === i ? (s.age - s.flash) / 42 : (tick - 288) / 64;
  const reach = Math.max(0, Math.min(1, (tick - 66) / 222, 1 - away));
  const r = 4.8 - 4.15 * reach * reach * (3 - 2 * reach);
  return { i, tick, a, r, x: TERRACE.x + Math.sin(a) * r, z: TERRACE.z + Math.cos(a) * r };
}

export const cage = {
  story,
  begin(run, events) {
    beginMemory(run, events, 4, { start: TERRACE, facing: TOWARD, y: TERRACE.y });
  },
  enter(run) {
    run.story = story();
    run.enemies = [];
    clearInput(run);
  },
  input(run, input) {
    const h = run.hero, d = Math.hypot(input.x ?? 0, input.z ?? 0);
    if (d > .1 && h.state === 'move') {
      h.fx = input.x / d;
      h.fz = input.z / d;
    }
    return { strike: input.strike, powerHeld: input.powerHeld };
  },
  contact(run, shape) {
    const s = run.story, p = hand(s);
    if (!p || s.struck === p.i || p.tick >= 288 || !touches(shape, p, .38)) return;
    s.struck = p.i;
    s.flash = s.age;
    s.light = 1;
  },
  update(run, events) {
    // Even the sword's ordinary half step stops at the ribs.
    Object.assign(run.hero, { x: TERRACE.x, z: TERRACE.z, vx: 0, vz: 0 });
    const s = run.story;
    s.skip = run.buttons.powerHeld ? s.skip + 1 : 0;
    if (s.skip >= SECOND || s.age + 1 === END) {
      clearInput(run);
      return finishMemory(run, events, 4, s.skip >= SECOND);
    }
    s.age++;
    if (s.age <= CALL && s.age % 72 === 1) {
      events.push({ type: 'cageBeat' });
      s.light = Math.max(.08, s.light * .92);
    }
    const p = hand(s);
    if (p?.tick === 288 && s.struck !== p.i) s.light = Math.max(.08, s.light * .48);
    if (s.age === CALL) events.push({ type: 'say', line: 'm4Back', always: true });
  }
};
