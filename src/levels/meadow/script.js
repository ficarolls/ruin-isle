import { CHESTS, deal, seeded } from '../../cards.js';
import { addEnemy, body, clearRay, distance, position, touches } from '../../enemies.js';
import { changeStep, gate as setGate, dropHeart, heal, offer } from '../../script.js';
import { ground, PLACES, SECRET_CHESTS } from './land.js';
import { initialMirrors, trace } from './puzzle.js';

const steps = ['grass', 'puzzle', 'court', 'warden', 'end'];
const reached = (name, target) => steps.indexOf(name) >= steps.indexOf(target);
const rosters = [['blob', 'blob', 'blob', 'raider'], ['blob', 'raider', 'tusker']];
const clock = keys => Object.fromEntries(keys.map(key => [key, 0]));

function start(step, from) {
  if (step === 'grass' && from === 'shore') return PLACES.shore;
  return PLACES[step] ?? (step === 'grass' ? PLACES.start : PLACES.warden);
}

const solidCache = new WeakMap();
const BUSH_SALT = 0x2d781ac3;

function solids(run) {
  const statue = !reached(run.stepName, 'warden') || run.enemies.some(e => e.state === 'wake');
  const big = ['rising', 'shut'].includes(run.story.chests.big);
  const { cut } = run.story;
  const old = solidCache.get(run);
  if (old && old.statue === statue && old.big === big && old.cut === cut && old.count === cut.length) return old.solids;
  const solids = [];
  if (statue) solids.push({ ...PLACES.statue, r: 1, name: 'statue' });
  if (big) solids.push({ ...PLACES.bigChest, r: .9 });
  solids.push(...PLACES.bushes.filter(bush => !cut.includes(bush.id)));
  solidCache.set(run, { statue, big, cut, count: cut.length, solids });
  return solids;
}

function spawnWave(run, index, events) {
  run.story.wave = index;
  run.story.stageAt = null;
  events.push({ type: 'wave', index });
  const farEnough = PLACES.spawns.filter(p => distance(p, run.hero) >= 4);
  rosters[index - 1].forEach((type, i) => addEnemy(run, type, farEnough[i], 'spawn', events));
}

function setup(run, step, events) {
  run.story.cut = [];
  run.story.stageAt = null;
  run.story.wave = 0;
  if (step === 'grass') {
    for (const blob of PLACES.blobs) addEnemy(run, 'blob', blob, 'sleep', events, { leashed: true });
  } else if (step === 'court') {
    if (run.story.chests.big !== 'open' && run.story.chests.big !== 'gone') run.story.chests.big = 'hidden';
    spawnWave(run, 1, events);
  } else if (step === 'warden') {
    addEnemy(run, 'warden', PLACES.statue, 'wake', events);
    events.push({ type: 'wake' });
  }
}

function story(run, { firstVisit, checkpoint }) {
  const { seed, stepName: step } = run;
  const solved = checkpoint?.solved ?? reached(step, 'court');
  if (!checkpoint && solved) {
    run.cards.push(deal(seed, run.cards, 'small', run.gifts)[0]);
    if (reached(step, 'warden')) run.cards.push(deal(seed, run.cards, 'big', run.gifts)[0]);
  }
  // The gentle first puzzle stays gentle when a checkpoint brings it back.
  const gentle = !solved && (checkpoint ? checkpoint.gentle : firstVisit);
  const mirrors = solved ? { A: 7, B: 3 } : initialMirrors(seed, gentle);
  const chests = checkpoint?.chests ?? { small: solved ? 'open' : 'shut', big: reached(step, 'warden') ? 'gone' : 'hidden' };
  run.gates = {
    front: solved ? 'open' : 'shut',
    court: step === 'puzzle' && chests.small === 'open' ? 'open' : 'shut',
    far: step === 'end' ? 'open' : 'shut'
  };
  run.gateTick = clock(['front', 'court', 'far']);
  return {
    mirrors, mirrorTick: clock(['A', 'B']), beam: trace(mirrors, run.gates), solved,
    chests, found: checkpoint?.found ?? [],
    chestTick: clock(['small', 'big']), wave: 0, stageAt: null, mirrorSwing: 0, gentle
  };
}

// A chest counts as opened once its card is taken.
function keep(run) {
  const { solved, gentle, chests, found } = run.story;
  const small = chests.small === 'open' && run.offerFrom !== 'small' ? 'open' : 'shut';
  const big = chests.big === 'gone' ? 'gone' : 'hidden';
  return { solved, gentle: gentle && !solved, chests: { small, big }, found: [...found] };
}

function kept({ step, cards, solved, gentle = false, chests, found = [] }) {
  if (typeof solved !== 'boolean' || typeof gentle !== 'boolean' || gentle && solved || !chests || typeof chests !== 'object' || Array.isArray(chests)) return null;
  if (!Array.isArray(found) || new Set(found).size !== found.length || found.some(name => !CHESTS.slice(2).includes(name))) return null;
  const { small, big } = chests;
  if (!['open', 'shut'].includes(small) || !['gone', 'hidden'].includes(big) || big === 'gone' && small !== 'open') return null;
  const length = Number(small === 'open') + Number(big === 'gone');
  const min = reached(step, 'warden') ? 2 : reached(step, 'court') ? 1 : 0;
  const max = reached(step, 'court') ? 2 : step === 'puzzle' ? 1 : 0;
  if (length < min || length > max || !solved && length || step === 'grass' && solved || cards.length !== length + found.length) return null;
  return { solved, gentle, chests: { small, big }, found: [...found] };
}

function gate(run, name, value, events) {
  if (run.gates[name] === value) return;
  setGate(run, name, value, events);
  run.story.beam = trace(run.story.mirrors, run.gates);
}

function openChest(run, which, point, events) {
  run.story.chests[which] = 'open';
  run.story.chestTick[which] = 0;
  events.push({ type: 'chest', which, ...position(point) });
  offer(run, events, which, giftsFor(run, which));
}

/** Seeker's Chime only points to secret chests: once none is left closed besides this one, no chest offers it, unless
 *  it is the last gift left to give (an empty chest would stop the run). */
function giftsFor(run, chest) {
  const closed = SECRET_CHESTS.some(c => c.name !== chest && !run.story.found.includes(c.name));
  const pool = closed ? run.gifts : run.gifts.filter(id => id !== 'seeker');
  return pool.some(id => !run.cards.includes(id)) ? pool : run.gifts;
}

/** A secret chest opens to a hero who stands by it on its own floor: not from below, not in a jump, not in a fall. */
function reachesSecret(run, chest) {
  const { hero } = run;
  return !run.story.found.includes(chest.name) && !hero.air && (hero.state === 'move' || hero.state === 'strike')
    && Math.abs(hero.y - chest.y) < .5 && distance(hero, chest.room) < chest.room.r && distance(hero, chest) <= run.tuning.stage.chestReach;
}

function onChoose(run, id, events, chest) {
  if (id === 'heart') {
    run.hero.maxHearts += run.tuning.cards.heart;
    heal(run, run.tuning.cards.heart, events);
  }
  if (chest === 'small') {
    run.story.chests.small = 'open';
    gate(run, 'court', 'open', events);
  } else if (chest === 'big') {
    run.story.chests.big = 'gone';
    run.story.chestTick.big = 0;
    run.story.stageAt = run.tick + run.tuning.stage.wakePause;
  } else if (CHESTS.slice(2).includes(chest) && !run.story.found.includes(chest)) {
    run.story.found.push(chest);
  }
}

function update(run, events) {
  const { mirrorTick, chestTick } = run.story;
  const turned = events.find(e => e.type === 'mirror')?.name;
  for (const key of Object.keys(mirrorTick)) if (key !== turned) mirrorTick[key]++;
  for (const key of Object.keys(chestTick)) chestTick[key]++;
  teachDodge(run, events);
  if (run.status !== 'play') return;
  const { hero, tuning } = run, stage = tuning.stage;
  const secret = SECRET_CHESTS.find(chest => reachesSecret(run, chest));
  if (secret) {
    events.push({ type: 'chest', which: secret.name, x: secret.x, z: secret.z, y: secret.y });
    offer(run, events, secret.name, giftsFor(run, secret.name));
    return;
  }
  if (run.stepName === 'grass' && hero.z < PLACES.puzzleLine) changeStep(run, 'puzzle', events);
  if (run.gates.front === 'opening' && run.gateTick.front >= stage.gate) gate(run, 'front', 'open', events);
  if (run.stepName === 'puzzle') {
    if (run.gates.front === 'open' && run.story.chests.small === 'shut' && distance(hero, PLACES.chest) <= stage.chestReach) {
      openChest(run, 'small', PLACES.chest, events);
    } else if (run.story.chests.small === 'open' && hero.z < PLACES.courtLine) {
      changeStep(run, 'court', events);
      gate(run, 'court', 'shut', events);
      run.enemies = [];
      run.marks = [];
      run.projectiles = [];
      run.lastImpact = -tuning.enemy.gap;
      heal(run, hero.maxHearts, events);
      spawnWave(run, 1, events);
    }
  } else if (run.stepName === 'court') {
    if (run.story.wave > 0 && !run.enemies.some(body)) {
      events.push({ type: 'waveClear', index: run.story.wave });
      if (run.story.wave === 1) {
        run.story.wave = 0;
        heal(run, 1, events);
        run.story.stageAt = run.tick + stage.wavePause;
      } else {
        run.story.wave = 0;
        if (run.story.chests.big === 'gone') run.story.stageAt = run.tick + stage.wakePause;
        else {
          run.story.chests.big = 'rising';
          run.story.chestTick.big = 0;
          run.solids = solids(run);
          ground.slide(hero, 0, 0, tuning.hero.radius, run.gates, run.solids);
        }
      }
    }
    if (run.story.stageAt === run.tick) {
      if (run.story.chests.big === 'hidden') spawnWave(run, 2, events);
      else {
        changeStep(run, 'warden', events);
        run.story.stageAt = null;
        run.projectiles = [];
        heal(run, hero.maxHearts, events);
        addEnemy(run, 'warden', PLACES.statue, 'wake', events);
        events.push({ type: 'wake' });
      }
    }
    if (run.story.chests.big === 'rising' && run.story.chestTick.big >= stage.chestRise) run.story.chests.big = 'shut';
    if (run.story.chests.big === 'shut' && distance(hero, PLACES.bigChest) <= stage.chestReach) {
      openChest(run, 'big', PLACES.bigChest, events);
    }
  } else if (run.stepName === 'warden' && run.enemies.some(e => e.type === 'warden' && e.state === 'dead')) {
    gate(run, 'far', 'open', events);
    changeStep(run, 'end', events);
  } else if (run.stepName === 'end' && run.stepTick >= stage.win) {
    run.status = 'won';
    events.push({ type: 'won' });
  }
}

/** A new game's first warning on the meadow slows time once, so the lesson to roll out of the red can be read and tried. */
function teachDodge(run, events) {
  const { story } = run;
  if (run.teach && story.taughtCast === undefined) {
    const tell = events.find(e => e.type === 'tell');
    if (tell) {
      Object.assign(story, { taughtCast: tell.cast, taughtBy: tell.id, slow: true });
      run.pace = run.tuning.meadow.teach;
    }
  }
  // A ground roll, the blow itself, or its warning gone (its foe died or called the blow off) gives time back.
  if (story.slow && (events.some(e => e.type === 'dash' && run.hero.roll || e.type === 'strike' && e.cast === story.taughtCast) ||
    !run.enemies.some(e => e.id === story.taughtBy && e.state === 'tell'))) {
    story.slow = false;
    run.pace = 1;
  }
}

function nearestMirror(run, shape) {
  const reach = { ...shape, r: shape.r + .35 };
  return [['A', PLACES.mirrorA], ['B', PLACES.mirrorB]]
    .filter(([name, point]) => touches(reach, point, .62) && clearRay(run, shape, point, ['mirror' + name]))
    .sort((a, b) => distance(shape, a[1]) - distance(shape, b[1]))[0];
}

function aim(run, shape) {
  if (!run.story.solved) return nearestMirror(run, shape)?.[0];
}

function contact(run, shape, events) {
  const cut = run.story.cut;
  for (const bush of PLACES.bushes) {
    if (cut.includes(bush.id) || !touches(shape, bush, bush.r) || !clearRay(run, shape, bush, [bush.id])) continue;
    cut.push(bush.id);
    events.push({ type: 'bushCut', id: bush.id, ...position(bush) });
    const chance = run.cards.includes('luck') ? run.tuning.cards.luckBush : run.tuning.meadow.heartChance;
    if (run.hero.hearts < run.hero.maxHearts && seeded(run.seed, BUSH_SALT + bush.id)() < chance) {
      dropHeart(run, 'bush:' + bush.id, bush, events);
    }
    run.solids = solids(run);
  }
  if (run.story.solved || run.story.mirrorSwing === run.stats.strikes) return;
  const mirror = nearestMirror(run, shape);
  if (!mirror) return;
  const [name, point] = mirror, old = run.story.beam.fed;
  run.story.mirrorSwing = run.stats.strikes;
  run.story.mirrors[name] = (run.story.mirrors[name] + 1) % 8;
  run.story.mirrorTick[name] = 0;
  run.story.beam = trace(run.story.mirrors, run.gates);
  events.push({ type: 'mirror', name, ...position(point) });
  for (const key of ['A', 'B', 'eye']) if (run.story.beam.fed[key] && !old[key]) events.push({ type: 'fed', name: key });
  if (run.story.beam.fed.eye) {
    run.story.solved = true;
    gate(run, 'front', 'opening', events);
    events.push({ type: 'solved' });
  }
}

export const meadow = {
  name: 'meadow', steps, rules: { jump: true, hearts: true, fire: false, push: .45 }, ...ground,
  secretChests: SECRET_CHESTS, start, setup, update, onChoose, aim, contact, story, solids, keep, kept
};
