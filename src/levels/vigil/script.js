import { addEnemy, damage, distance } from '../../enemies.js';
import { changeStep } from '../../script.js';
import { ground, solids, SQUARE, start } from './land.js';

// The Last Keeper's night: the bridge, the crowd on the square, the guardian, the King, the fall into the sea.
// colossus, king and fall are short passages until their own work fills them.
const steps = ['bridge', 'horde', 'colossus', 'king', 'fall'];
export const POWERS = ['hammer', 'spear', 'dawn', 'fire'];

/** Every field of the story, full for any step a run may begin at: the parts of the prologue share it. */
function fresh(step) {
  const spent = step === 'fall';
  return {
    wave: 0, waveAt: null, waveEnd: null,
    // The Keeper's four powers, the charge of the Dawn (0 to 1), the four pillars of light (0 to 1 each).
    powers: Object.fromEntries(POWERS.map(name => [name, !spent])),
    charge: 0, pillars: POWERS.map(() => spent ? 0 : 1),
    // The Keeper's sword burns until the King breaks it.
    sword: spent ? 'broken' : 'burning'
  };
}

/** Spots on three rings inside the balustrade, spread round the square; the ones close to the hero are left out. */
function spots(run, count) {
  const { hero, tuning } = run, out = [];
  for (const [ring, r] of [[0, SQUARE.r - 2], [1, SQUARE.r - 4.2], [2, SQUARE.r - 6.6]]) for (let i = 0; i < 12; i++) {
    const angle = (i + ring * .5) / 12 * Math.PI * 2 + run.story.wave * .37;
    const point = { x: SQUARE.x + Math.sin(angle) * r, z: SQUARE.z + Math.cos(angle) * r };
    if (out.length < count && distance(point, hero) >= tuning.vigil.spawnGap) out.push(point);
  }
  return out;
}

function startWave(run, index, events) {
  const { story, tuning } = run, size = tuning.vigil.waves[index - 1], count = size.husk + size.soldier;
  Object.assign(story, { wave: index, waveAt: null, waveEnd: run.tick + tuning.vigil.wave });
  // The Dawn is full for the last wave, whatever the shades took before.
  if (index === tuning.vigil.waves.length) story.charge = 1;
  // Soldiers stand apart on the outer ring, so they come at the hero from different sides.
  const points = spots(run, count), outer = Math.min(points.length, 12);
  const soldiers = new Set(Array.from({ length: size.soldier }, (_, i) => Math.floor((i + .25) * outer / size.soldier)));
  points.forEach((point, i) => addEnemy(run, soldiers.has(i) ? 'soldier' : 'husk', point, 'spawn', events));
  events.push({ type: 'horde', index, count });
}

const crowd = run => run.enemies.filter(e => run.tuning[e.type].crowd);

/** The statues' bowls flare when a wave has lived its time: the fire burns every shade still standing. */
function flare(run, events) {
  events.push({ type: 'flare', index: run.story.wave });
  for (const e of crowd(run)) if (e.hp) damage(run, e, e.hp, events, { fire: true, flare: true });
}

function horde(run, events) {
  const { story, tuning } = run, spec = tuning.vigil;
  if (story.waveAt === null) {
    const standing = crowd(run).some(e => e.hp);
    if (standing && run.tick >= story.waveEnd) flare(run, events);
    else if (!standing) events.push({ type: 'waveClear', index: story.wave });
    else return;
    story.waveAt = run.tick + spec.pause;
    story.waveEnd = null;
    return;
  }
  if (run.tick < story.waveAt) return;
  if (story.wave < spec.waves.length) startWave(run, story.wave + 1, events);
  else {
    changeStep(run, 'colossus', events);
    // The guardian rises: its knee is no longer stone in the way (land.js says when it is).
    run.solids = solids(run);
  }
}

function setup(run, step, events) {
  run.story = fresh(step);
  if (step === 'horde') startWave(run, 1, events);
}

function update(run, events) {
  const { tuning, stepName, stepTick, hero } = run, spec = tuning.vigil;
  if (stepName === 'bridge') {
    // On the square, or when the bridge has waited long enough, the crowd comes.
    if (distance(hero, SQUARE) < SQUARE.r - spec.enter || stepTick >= spec.bridge) {
      changeStep(run, 'horde', events);
      startWave(run, 1, events);
    }
  } else if (stepName === 'horde') horde(run, events);
  else if (stepTick >= spec.passage) {
    if (stepName === 'colossus') changeStep(run, 'king', events);
    else if (stepName === 'king') {
      for (const name of POWERS) run.story.powers[name] = false;
      run.story.pillars = run.story.pillars.map(() => 0);
      run.story.sword = 'broken';
      changeStep(run, 'fall', events);
    } else if (stepName === 'fall' && run.status === 'play') {
      run.status = 'won';
      events.push({ type: 'won' });
    }
  }
}

export const vigil = {
  name: 'vigil', steps, prologue: true, unfinished: true,
  // tells: 'body': the marks of a blow stay in the rules, the picture shows them on the foe and not on the ground.
  rules: { jump: true, hearts: false, fire: true, push: 1.1, tells: 'body' }, ...ground, solids, start, setup, update,
  // No card can be won here, and nothing of it is saved.
  kept: ({ cards }) => cards.length ? null : {}
};
