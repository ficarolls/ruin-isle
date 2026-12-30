import { doors } from '../isle/make.js';
import { dropPresses } from '../../script.js';

export const HOLD_TICKS = 60;
export const gifts = ['Hammer', 'Dawn', 'Flame', 'Spear'];
// Reading time at 60 ticks/s. The next line starts on the frame that
// notices the end of the previous one. Allow one 20 Hz frame per line.
// Tests check the numbers against the words. Neither the page's clock nor
// the caption queue participates in a simulation step.
const crown = 219, gift = 183, cloak = 165, dialogue = 219 + 237;
export const prettier = 111;
export const maxSpeech = prettier + crown + 4 * gift + cloak;

// A resumed line is read from its beginning. Rebuild the unpaid suffix
// from the newest gift backwards and include the whole interrupted line.
// The cloak restarts on its own beat, so only carry it into a dawn save.
export function savedSpeech(step, s, prettierOwed) {
  if (step !== 'let' && step !== 'dawn') return 0;
  if (s.age == null) return s.speech ?? 0;
  // At victory the crown has not spoken yet. After that, its full slot
  // will be added again by the opening tick, even on a second Continue.
  // A stand-alone checkpoint has no transcript. Only a page snapshot
  // can confirm that the line ended within the last frame of its slot.
  const opening = prettierOwed === false ? 0 : prettier;
  if (!s.n) return s.speech > (s.age ? crown : 0) ? opening : 0;
  const elapsed = s.n === 4 ? s.age ?? 0 : 0;
  const left = (s.speech ?? 0) - elapsed;
  if (left <= 0) return 0;
  let full = step === 'dawn' ? cloak : 0;
  // The one-minute reminder, if still pending, can fall between two
  // gifts. Its original crown was already paid before the reminder.
  for (let i = s.n; i >= 0 && full < left; i--) {
    if (i === (s.remindedAt ?? 0)) full += crown;
    if (i && full < left) full += gift;
  }
  return full < left ? full + opening : full;
}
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
export function advance(run, name, events, skipped) {
  const p = finale(run);
  if (run.part === 'summit') run.stepName = name;
  else p.step = name;
  run.stepTick = 0;
  p.story.age = 0;
  dropPresses(run);
  events.push({ type: 'save', why: name, ...(skipped ? { skipped } : {}) });
}
export function choiceStep(run, input, events) {
  const step = beat(run);
  if (!step || run.status !== 'play') return false;
  const s = finale(run).story, b = run.buffer;
  const scene = step === 'let' && s.n === 4 ? 'cloak' : step;
  const film = films[scene];
  if (!film && step !== 'let' && step !== 'lantern') return false;
  if (scene === 'let' && s.speech) s.speech--;
  const say = line => {
    if (scene === 'let') s.speech = (s.speech ?? 0) + (line === 'crownHold' ? crown : gift);
    events.push({ type: 'say', line, always: true });
  };
  const age = s.age ?? 0;
  s.age = age + 1;
  if (!input.powerHeld && !input.power) { b.armed = true; b.holdTicks = 0; }
  if (b.armed && input.power && input.powerHeld) { b.armed = false; b.holdTicks = 1; }
  else if (input.powerHeld && b.holdTicks) b.holdTicks++;
  else b.holdTicks = 0;
  const held = b.holdTicks === HOLD_TICKS;
  if (film) {
    const [duration, next, ...cues] = film;
    for (const [tick, line] of cues) if (tick === age) say(line === 'dawnWho' && run.friends.pip !== 'helped' ? 'dawnWhoHalden' : line);
    const end = scene === 'dawn' ? Math.max(duration, (s.speech ?? 0) + dialogue) : duration;
    if (held || s.age >= end) {
      if (next === 'free') { doors.finish(run, events); run.crossing = 'free'; }
      else {
        // During these two films the counter is the debt at entry. Age
        // pays it down without lengthening either the holds or the cloak.
        if (scene === 'cloak') s.speech = held ? 0 : Math.max(0, (s.speech ?? 0) + cloak - duration);
        if (scene === 'dawn') { delete s.speech; delete s.remindedAt; }
        advance(run, next, events, held ? scene : undefined);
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
    if (step === 'let' && s.age === 3600) {
      s.remindedAt = s.n;
      say('crownHold');
    }
    if (held) {
      if (step === 'lantern') advance(run, 'crown', events);
      else {
        say('let' + gifts[s.n++]);
        advance(run, 'let', events);
        if (s.n < 4) s.age = age + 1;
      }
    }
  }
  return true;
}
