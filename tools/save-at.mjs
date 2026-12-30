// A save of the isle at a place of the story, for checks of the real page: `node tools/save-at.mjs bowl|hearth` prints
// the two localStorage values ({ "ruin-isle.isle-trial": ..., "ruin-isle.save": ... }) as one JSON line.
// bowl: on the crag's top after memory 1, Flick's "Jump." said, before the first flight. hearth: landed, by the bakery.
// coldbowl: on the crag's top by the cold bowl, the Watcher behind, its fire not yet lit (the way on without a reload).
// dawnFunny and dawnLantern: Continue with both lines owed, or just Tavi's answer.
import { LEVELS } from '../src/levels/index.js';
import { createRun, step } from '../src/sim.js';
import { keepIsle } from '../src/story.js';
import { writeIsleSave, emptyIsle, ISLE_KEY, SAVE_KEY } from '../src/app/save.js';
import { HOUSES } from '../src/levels/isle/hearth/village.js';
import { SHELLS, out } from '../src/levels/isle/hearth/shell.js';

const where = process.argv[2] ?? 'bowl', level = LEVELS.isle, run = createRun({ level: 'isle' });
let game, owed = [];
Object.assign(run.tale, { phase: 'isle', memory: null });
if (where !== 'coldbowl') {
  run.lit = ['meadow'];
  run.powers.spear = true;
  run.arts = { ...(run.arts ?? {}), counter: true };
  run.parts.meadow.done = true;
}
const stand = (at, face) => {
  const y = level.floor(at.x, at.z, 99, run)?.y ?? level.land(at.x, at.z);
  Object.assign(run.hero, { ...at, y, px: at.x, pz: at.z, py: y, fx: face.x, fz: face.z, safe: { ...at, y, support: 0 } });
};
if (where === 'bowl') {
  for (const c of level.colliders) if (c.gate && !c.gate.startsWith('door-')) run.gates[c.gate] = 'open';
  Object.assign(run.story, { bowl: 'lit', jumpTold: true, flown: false });
  if (run.story.chests) run.story.chests.small = 'open';
  run.stepName = 'free';
  const bowl = level.parts.find(p => p.name === 'meadow').anchors.find(p => p.y === 46);
  stand(bowl, { x: 0, z: -1 });
  for (let i = 0; i < 20; i++) step(run, {});
  run.parts.meadow.anchor = { x: run.hero.x, z: run.hero.z, y: run.hero.y, support: 0 };
} else if (where === 'coldbowl') {
  for (const c of level.colliders) if (c.gate && !c.gate.startsWith('door-')) run.gates[c.gate] = 'open';
  Object.assign(run.story, { bowl: 'cold' });
  if (run.story.chests) run.story.chests.small = 'open';
  run.stepName = 'free';
  const bowl = level.parts.find(p => p.name === 'meadow').anchors.find(p => p.y === 46);
  stand(bowl, { x: bowl.fx, z: bowl.fz });
  for (let i = 0; i < 20; i++) step(run, {});
  run.parts.meadow.anchor = { x: run.hero.x, z: run.hero.z, y: run.hero.y, support: 0 };
} else if (where === 'hearth') {
  level.goTo(run, 'hearth', []);
  level.setup(run, 'play');
  const h = HOUSES[5], d = SHELLS[5].door, at = out(h, d.a, d.f + 1.6);
  stand(at, { x: 0, z: -1 });
  for (let i = 0; i < 30; i++) step(run, {});
  run.parts.hearth.anchor = { x: run.hero.x, z: run.hero.z, y: run.hero.y, support: 0 };
} else if (['dawnFunny', 'dawnLantern', 'dawnTurns'].includes(where)) {
  const { FIGHTS } = await import('../src/lab/fights.js');
  game = keepIsle(FIGHTS['summit-halden'].setup({ seed: 7 }));
  game.parts.summit.step = where === 'dawnTurns' ? 'epilogue' : 'dawn';
  game.parts.summit.story.n = 4;
  owed = where === 'dawnFunny' ? ['dawnFunny', 'dawnLantern'] : [where];
} else throw new Error(`No such place: ${where}`);
const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
writeIsleSave(storage, { ...emptyIsle(), game: game ?? keepIsle(run), lessons: [], owed });
console.log(JSON.stringify({ [ISLE_KEY]: store.get(ISLE_KEY), [SAVE_KEY]: JSON.stringify({ v: 1, ftue: 'seen' }) }));
