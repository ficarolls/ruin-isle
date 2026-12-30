import { doors } from '../isle/make.js';
import { dropPresses } from '../../script.js';

const lines = ['letHammer', 'letDawn', 'letFlame', 'letSpear'];
const films = {
  crown: [840, 'ascent', [0, 'lanternBye'], [240, 'orrinWarm']],
  cloak: [240, 'dawn', [0, 'letCloak']],
  dawn: [600, 'epilogue', [0, 'dawnFunny']],
  epilogue: [720, 'credits', [0, 'dawnWho'], [420, 'dawnAgain']],
  credits: [600, 'free']
};
export const finale = run => run.part === 'summit' ? run : run.tale?.phase === 'temple' ? run.parts?.summit : null;
export const beat = run => run.part === 'summit' ? run.stepName : finale(run)?.step;
export const warning = run => beat(run) === 'camp' && run.hero.z < 94 && run.tale.mended;
export const consent = run => warning(run) && run.story.notice >= 60 && run.story.released && !run.hero.air;
export function advance(run, name, events) {
  const p = finale(run);
  if (run.part === 'summit') run.stepName = name;
  else p.step = name;
  run.stepTick = 0;
  p.story.age = 0;
  dropPresses(run);
  events.push({ type: 'save', why: name });
}
export function prompt(run) {
  const step = beat(run);
  if (warning(run)) return 'bridgeLast';
  if (step === 'lantern') return 'HOLD — OPEN';
  if (step === 'let' && run.story.n < 4) return 'HOLD — LET GO';
  if (step === 'credits') return 'Ruin Isle';
  return null;
}
export function choiceStep(run, input, events) {
  const step = beat(run);
  if (!step || run.status !== 'play') return false;
  const s = finale(run).story, b = run.buffer;
  const film = films[step === 'let' && s.n === 4 ? 'cloak' : step];
  if (!film && step !== 'let' && step !== 'lantern') return false;
  const say = line => events.push({ type: 'say', line, always: true });
  const age = s.age ?? 0;
  s.age = age + 1;
  if (!input.powerHeld && !input.power) { b.armed = true; b.holdTicks = 0; }
  if (b.armed && input.power && input.powerHeld) { b.armed = false; b.holdTicks = 1; }
  else if (input.powerHeld && b.holdTicks) b.holdTicks++;
  else b.holdTicks = 0;
  const held = b.holdTicks === 60;
  if (film) {
    const [duration, next, ...cues] = film;
    for (const [tick, line] of cues) if (tick === age) say(line === 'dawnWho' && run.friends.pip !== 'helped' ? 'dawnWhoHalden' : line);
    if (held || s.age >= duration) {
      if (next === 'free') { doors.finish(run, events); run.crossing = 'free'; }
      else {
        advance(run, next, events);
        if (next === 'epilogue') run.crossing = 'epilogue';
        if (next === 'ascent') {
          run.enemies = [];
          say('crownAlone');
        }
      }
    }
  } else {
    if (!age && !s.n) say(step === 'lantern' ? 'lanternOpen' : 'crownHold');
    if (step === 'lantern' && s.age === 1800) say('lanternWait');
    if (step === 'let' && s.age === 3600) say('crownHold');
    if (held) {
      if (step === 'lantern') advance(run, 'crown', events);
      else {
        say(lines[s.n++]);
        advance(run, 'let', events);
        if (s.n < 4) s.age = age + 1;
      }
    }
  }
  return true;
}
