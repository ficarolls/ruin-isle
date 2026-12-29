// Mother Tide's first attempt, from the ledge. A fixture for tide-limits, separate from the
// historic tide-1 on the trench floor. An unlit place can already have given its power.
import { createRun, step } from '../sim.js';
import { LEVELS } from '../levels/index.js';
import { endHunt, endMemory, talePhase, win } from '../story.js';
import { fill, gaitOf } from '../arsenal.js';
import { ring, step as advanceSea, TIMES } from '../levels/isle/shore/tide.js';

export const TIDE_ENTRIES = [];
for (const before of [[], ['forest'], ['cave'], ['forest', 'cave'], ['cave', 'forest']]) {
  const lit = ['meadow', ...before];
  for (const flame of [false, true]) for (const hammer of [false, true]) {
    if (!flame && lit.includes('forest') || !hammer && lit.includes('cave')) continue;
    for (const dawn of [false, true]) {
      const powers = ['spear', ...flame ? ['flame'] : [], ...hammer ? ['hammer'] : [], ...dawn ? ['dawn'] : []];
      TIDE_ENTRIES.push({ name: lit.join('-') + ':' + powers.join('-'), lit, powers, dawn });
    }
  }
}

export function enterTide({ seed, tuning }, name) {
  const entry = TIDE_ENTRIES.find(e => e.name === name);
  if (!entry) throw new Error(`Unknown Tide entry ${name}`);
  // The small chest's Wind Cut on the recorded road. No help, no Stone Heart, no prior defeat.
  const run = createRun({ seed, tuning, level: 'isle', loadout: ['wind'] });
  run.tale.phase = 'isle';
  for (const part of entry.lit) {
    talePhase(run, [{ type: 'light', part }]);
    endMemory(run);
    if (run.tale.hunt === 'pending') {
      talePhase(run, [{ type: 'part', from: part }]);
      endHunt(run);
    }
  }
  for (const power of entry.powers) win(run, power);
  fill(run, []);
  LEVELS.isle.goTo(run, 'shore', []);
  const s = run.story;
  s.groups.reef.state = 'cleared';
  if (entry.dawn) s.mist = 'gone';
  Object.assign(s.floater, { floated: true, share: 1 });
  ring(s.tide, 'high');
  ring(s.tide, 'low');
  // Seed 7, first tideFight after the bells, either via the spiral or straight from the reef.
  const approach = 121;
  advanceSea(s.tide, [], TIMES.hold + (entry.dawn ? 2694 : 3111) - approach);
  const x = 60, z = -421, y = LEVELS.isle.floor(x, z, 20, run).y;
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, top: y, fx: 0, fz: -1, ramp: gaitOf(run).ramp,
    safe: { x, z, y, support: 0 } });
  for (let i = 0; i < approach + 10; i++) {
    if (step(run, { z: -1 }).some(e => e.type === 'tideFight' && e.state === 'on')) return run;
  }
  throw new Error(`Did not reach Mother Tide from the ledge: ${name}`);
}
