// The cave's folk (story.md "Жители и их просьбы", isle-cave plan §7): Nib crouched in the gallery's niche, who will not
// fight, and Dorn the miner by his old shaft on the lake's south shore. Grey until the cave's fire; then he wakes, says
// the echo no longer answers, and whistles three notes: struck in his order on the shaft's crystals, they bring the echo
// back. A wrong note costs nothing: the crystals hum flat and he whistles again. All rules; the view reads the story.
import { distance, position, touches } from '../../../enemies.js';
import { DORN, NIB } from './land.js';
import { ECHO } from './toys.js';

export const FOLK = {
  nib: { wave: 4.5 },
  dorn: { wake: 6, ask: 4, leave: 9,
    /** His whistle: the crystals in this order (their notes, their signs: ring, star, moon). */
    tune: [3123, 3120, 3124] }
};
const ECHO_IDS = new Set(ECHO.map(t => t.id));

export const newFolk = () => ({ nibWaved: false, dorn: { asked: false, got: 0 } });

/** A tick of the cave's folk: Nib waves to who comes near; Dorn wakes after the fire, asks, listens to the crystals. */
export function folkStep(run, events) {
  const s = run.story, f = (s.folk ??= newFolk()), { hero } = run, friends = run.friends;
  if (!friends) return;
  if (friends.nib !== 'gone' && !f.nibWaved && distance(hero, NIB) < FOLK.nib.wave && !hero.air) {
    f.nibWaved = true;
    if (friends.nib === 'asleep') friends.nib = 'awake';
    events.push({ type: 'nib', state: 'wave', ...position(NIB) });
  }
  const lit = run.lit?.includes('cave'), d = distance(hero, DORN), dorn = f.dorn;
  if (!lit || friends.dorn === 'helped') return;
  if (friends.dorn === 'asleep' && d < FOLK.dorn.wake) {
    friends.dorn = 'awake';
    events.push({ type: 'dorn', state: 'wake', ...position(DORN) }, { type: 'say', line: 'dornHello' }, { type: 'save', why: 'dorn' });
    return;
  }
  if (friends.dorn !== 'awake') return;
  if (dorn.asked && d > FOLK.dorn.leave) Object.assign(dorn, { asked: false, got: 0 });
  if (!dorn.asked && d < FOLK.dorn.ask) {
    Object.assign(dorn, { asked: true, got: 0 });
    events.push({ type: 'whistle', tune: FOLK.dorn.tune, signs: FOLK.dorn.tune.map(id => ECHO.find(t => t.id === id).sign), ...position(DORN) },
      { type: 'say', line: 'dornWhistle' });
  }
  if (!dorn.asked) return;
  for (const e of events) {
    if (e.type !== 'ring' || !ECHO_IDS.has(e.id)) continue;
    if (e.id === FOLK.dorn.tune[dorn.got]) {
      dorn.got++;
      events.push({ type: 'echoNote', id: e.id, n: dorn.got, x: e.x, z: e.z });
      if (dorn.got === FOLK.dorn.tune.length) {
        friends.dorn = 'helped';
        events.push({ type: 'echoBack', ...position(DORN) }, { type: 'say', line: 'dornEcho' }, { type: 'save', why: 'dorn' });
        return;
      }
    } else {
      dorn.got = 0;
      events.push({ type: 'echoFlat', id: e.id, x: e.x, z: e.z });
    }
  }
}

/** A blow of the hero: Nib does not fight back. Struck, he is gone for good, and Flick says only one thing. */
export function strikeNib(run, shape, events) {
  if (!run.friends || run.friends.nib === 'gone' || !touches(shape, NIB, NIB.r)) return false;
  run.friends.nib = 'gone';
  events.push({ type: 'nib', state: 'gone', ...position(NIB) }, { type: 'say', line: 'nibGone', always: true }, { type: 'save', why: 'nib' });
  return true;
}
