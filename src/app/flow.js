import { isIsle, isPrologue } from '../levels/index.js';

// The place of the first launch: its prologue.
export const FIRST = 'vigil';
// Where the water leads after it, and where Continue goes: the isle (the old meadow's players come here too).
export const HOME = 'isle';
/** A resume word of the old game ('meadow') means the isle now. */
const homeWord = resume => resume === 'meadow' ? HOME : resume;
export const STATES = ['loading', 'prologue', 'water', 'shore', 'menu', 'confirm', 'credits', 'playing', 'choosing', 'paused', 'settings', 'moves', 'result', 'book', 'map'];

const buttons = ['menu', 'confirm', 'credits', 'choosing', 'paused', 'settings', 'moves', 'result', 'book', 'map'];
const emptyWater = () => ({ ready: false, long: false, failed: false });

export function createFlow({ seen, checkpoint, resume: said = null, at = null }) {
  const resume = homeWord(said);
  const level = at?.level ?? (resume === 'shore' || resume === HOME && checkpoint ? HOME : isPrologue(resume) || !seen ? FIRST : HOME);
  return {
    state: 'loading', back: null, stack: [], fresh: false, level, seen: !!seen, checkpoint: !!checkpoint,
    after: 'shore', water: emptyWater(), stage: level, resume, at
  };
}

export const playable = flow => flow.state === 'playing' || flow.state === 'prologue';
export const inPrologue = flow => isPrologue(flow.level);
export const screenOf = flow => playable(flow) || flow.state === 'shore' ? null : flow.state;

const unchanged = flow => ({ flow, effects: [] });

function enter(flow, state, effects = [], fields = {}) {
  // `fresh`: the hero in the cove has not been played yet, so Continue may simply hand the hero over.
  const fresh = state === 'playing' ? false : flow.fresh;
  return {
    flow: { ...flow, back: null, stack: [], fresh, ...fields, state },
    effects: buttons.includes(state) ? [...effects, { type: 'focus', state }] : effects
  };
}

function open(flow, state) {
  return enter(flow, state, [], { back: flow.state, stack: [...flow.stack, flow.state] });
}

function returnTo(flow) {
  const stack = flow.stack.slice(0, -1);
  return enter(flow, flow.back, [], { stack, back: stack.at(-1) ?? null });
}

function loaded(flow) {
  const { at, resume, stage, checkpoint } = flow;
  const fields = { at: null, resume: null, water: emptyWater() };
  if (at) return enter(flow, isPrologue(at.level) ? 'prologue' : 'playing', [{ type: 'start', ...at }], fields);
  if (isPrologue(stage)) return enter(flow, 'prologue', [
    { type: 'start', level: stage }, { type: 'resume', level: stage }
  ], fields);
  // A reload behind the water or during the shore scene goes on to the shore, as the water would have.
  if (resume === 'shore') return enter(flow, 'shore', [
    { type: 'start', level: HOME, from: 'shore' }, { type: 'scene', name: 'shore' }
  ], { ...fields, resume: 'shore', fresh: true });
  if (resume === HOME && checkpoint) return enter(flow, 'playing', [
    { type: 'start', level: HOME, checkpoint: true }, { type: 'resume', level: HOME }
  ], fields);
  return enter(flow, 'menu', [{ type: 'start', level: HOME, from: 'shore' }], { ...fields, fresh: true });
}

function crossWater(flow, after) {
  return enter(flow, 'water', [
    { type: 'save', seen: true }, { type: 'resume', level: after === 'shore' ? 'shore' : null }, { type: 'veil', on: true }, { type: 'load', stage: HOME }
  ], { seen: true, after, stage: HOME, level: HOME, water: emptyWater() });
}

function waterReady(flow, field) {
  if (flow.water[field]) return unchanged(flow);
  const water = { ...flow.water, [field]: true };
  flow = { ...flow, water };
  // The stage and the scene must both finish before the veil comes off.
  if (!water.ready || !water.long) return { flow, effects: [] };
  const effects = [{ type: 'veil', on: false }, { type: 'start', level: HOME, from: 'shore' }];
  if (flow.after === 'shore') effects.push({ type: 'scene', name: 'shore' });
  return enter(flow, flow.after, effects, { fresh: true });
}

function newRun(flow) {
  return enter(flow, 'loading', [{ type: 'save', checkpoint: null }, { type: 'resume', level: FIRST }, { type: 'load', stage: FIRST }],
    { level: FIRST, stage: FIRST, checkpoint: false, at: null, resume: FIRST, water: emptyWater() });
}

function skip(flow) {
  if (flow.state === 'prologue' || ['paused', 'settings', 'moves'].includes(flow.state) && flow.stack[0] === 'prologue') {
    return crossWater(flow, 'menu');
  }
  // In the dark water after the prologue a skip leaves the shore out: the water ends straight in the menu.
  if (flow.state === 'water' && flow.after === 'shore') return { flow: { ...flow, after: 'menu' }, effects: [{ type: 'resume', level: null }] };
  return unchanged(flow);
}

function menuChoice(flow, choice) {
  switch (choice) {
    case 'continue': {
      // A run left through the pause menu is not continued as it stood: only its checkpoint counts.
      const start = flow.checkpoint ? { type: 'start', level: HOME, checkpoint: true }
        : flow.fresh ? { type: 'start', level: HOME, from: 'shore', keep: true } : { type: 'start', level: HOME, from: 'shore' };
      return enter(flow, 'playing', [start, { type: 'resume', level: HOME }], { level: HOME });
    }
    case 'new': return flow.checkpoint || flow.seen ? open(flow, 'confirm') : newRun(flow);
    case 'settings': return open(flow, 'settings');
    case 'credits': return open(flow, 'credits');
    default: return unchanged(flow);
  }
}

export function next(flow, event) {
  const { state } = flow;
  const pausable = playable(flow) || state === 'choosing';
  switch (event?.type) {
    case 'boot':
      if (state === 'loading') return { flow, effects: [{ type: 'load', stage: flow.stage }] };
      break;
    case 'loaded':
      if (state === 'loading') return loaded(flow);
      if (state === 'water') return waterReady(flow, 'ready');
      break;
    case 'water-long':
      if (state === 'water') return waterReady(flow, 'long');
      break;
    case 'load-failed':
      if ((state === 'loading' || state === 'water') && !flow.water.failed) return {
        flow: { ...flow, water: { ...flow.water, failed: true } }, effects: []
      };
      break;
    case 'retry':
      if ((state === 'loading' || state === 'water') && flow.water.failed) return {
        flow: { ...flow, water: { ...flow.water, failed: false } }, effects: [{ type: 'load', stage: flow.stage }]
      };
      break;
    case 'skip': return skip(flow);
    case 'won':
      if (state === 'prologue' && isPrologue(event.level) && event.level === flow.level) return crossWater(flow, 'shore');
      if (state === 'playing' && !isPrologue(event.level) && event.level === flow.level) return enter(flow, 'result', [
        { type: 'save', checkpoint: null }, { type: 'resume', level: null }
      ], { checkpoint: false });
      break;
    case 'shore-done':
      if (state === 'shore') return enter(flow, 'menu', [{ type: 'resume', level: null }]);
      break;
    case 'menu':
      if (state === 'menu') return menuChoice(flow, event.choice);
      if (state === 'result' && event.choice === 'main') return enter(flow, 'menu', [
        { type: 'start', level: HOME, from: 'shore' }
      ], { fresh: true });
      break;
    case 'confirm-yes':
      // The isle asks from its pause: yes erases its save whole and starts it again (island-save spec).
      if (state === 'confirm' && isIsle(flow.level) && flow.back === 'paused') return enter(flow, 'playing', [{ type: 'isle-new' }, { type: 'start', level: flow.level }]);
      // From the main menu a New Game is the whole game again: the isle's save goes, the prologue opens.
      if (state === 'confirm') {
        const fresh = newRun(flow);
        return { ...fresh, effects: [{ type: 'isle-new' }, ...fresh.effects] };
      }
      break;
    case 'confirm-no':
      if (state === 'confirm') return returnTo(flow);
      break;
    case 'checkpoint':
      if (flow.level === HOME && ['playing', 'choosing'].includes(state)) return {
        flow: { ...flow, checkpoint: true }, effects: [{ type: 'save', checkpoint: event.value }]
      };
      break;
    case 'save-updated':
      return { flow: { ...flow, checkpoint: !!event.checkpoint, seen: !!event.seen }, effects: [] };
    case 'offer':
      if (state === 'playing') return enter(flow, 'choosing');
      break;
    case 'chosen':
      if (state === 'choosing') return enter(flow, 'playing');
      break;
    case 'pause':
      if (pausable) return open(flow, 'paused');
      if (state === 'shore') return enter(flow, 'menu', [{ type: 'resume', level: null }]);
      if (['paused', 'settings', 'moves', 'credits', 'confirm', 'book', 'map'].includes(state)) return returnTo(flow);
      break;
    case 'hidden':
      if (pausable) return open(flow, 'paused');
      break;
    case 'lectern':
      // The Hearth's lectern opens the Book of Falls; Back returns to play.
      if (playable(flow) && isIsle(flow.level)) return open(flow, 'book');
      break;
    case 'resume':
      if (state === 'paused') return returnTo(flow);
      break;
    case 'pause-menu':
      if (state === 'paused') {
        if (event.choice === 'resume') return returnTo(flow);
        if (event.choice === 'settings') return open(flow, 'settings');
        if (event.choice === 'moves') return open(flow, 'moves');
        if (event.choice === 'skip' && inPrologue(flow)) return skip(flow);
        // The isle's pause holds Tavi's map and his Book of Falls, and a New Game that asks first.
        if (isIsle(flow.level) && (event.choice === 'book' || event.choice === 'map')) return open(flow, event.choice);
        if (isIsle(flow.level) && event.choice === 'new') return open(flow, 'confirm');
        // The menu is not play: a reload from it must open the menu again.
        if (event.choice === 'main' && !inPrologue(flow)) {
          const effects = [{ type: 'resume', level: null }];
          if (event.down) effects.push({ type: 'start', level: HOME, from: 'shore' });
          return enter(flow, 'menu', effects, { fresh: !!event.down });
        }
      }
      break;
    case 'back':
      if (['settings', 'moves', 'credits', 'confirm', 'book', 'map'].includes(state)) return returnTo(flow);
      break;
    case 'again':
      if (state === 'result') return enter(flow, 'playing', [
        { type: 'start', level: HOME, from: 'shore' }, { type: 'resume', level: HOME }
      ]);
      break;
    // The speed lab restarts its measured route without going through the player's menu.
    case 'lab-start':
      if (event.part?.level === flow.stage) return enter(flow, isPrologue(flow.stage) ? 'prologue' : 'playing', [
        { type: 'start', ...event.part }
      ], { level: flow.stage });
      // Another place: load it first, then start there.
      if (Object.hasOwn(event.part ?? {}, 'level')) {
        const { level, step, from, seed } = event.part;
        return enter(flow, 'loading', [{ type: 'load', stage: level }],
          { stage: level, level, at: { level, step, from, seed }, water: emptyWater() });
      }
      break;
    case 'lost': {
      // Settings opened from a pause still stand on a run: what lies at the bottom of the stack decides.
      const under = flow.stack[0] ?? state;
      const level = under === 'loading' ? (isPrologue(flow.stage) ? flow.stage : flow.resume)
        : under === 'water' ? (flow.after === 'shore' ? 'shore' : null) : under === 'shore' ? 'shore'
        : ['playing', 'prologue', 'choosing'].includes(under) ? flow.level : null;
      return enter(flow, 'loading', [{ type: 'resume', level }, { type: 'reload' }]);
    }
  }
  return unchanged(flow);
}
