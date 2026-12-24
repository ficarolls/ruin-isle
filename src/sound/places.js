import { AMBIENCE_NOISE, layers } from './engine.js';
import { PARTS } from './score.js';

// Which sounds belong to one place: they load with it and leave memory when the game goes to another place
// (they fall silent, leave the memory count, and load again when the place comes back). A sound named in no
// place is heard everywhere and stays: steps, the hero, the menu, common hits, fire, ambience loops, music parts.
// A name may stand in two places; it stays while the game is in either. `name*` takes every sound starting so.
// The key is the level id, as `sound.scene(name, { level })` gets it. A new place or sound is one more line.
export const PLACES = {
  meadow: ['bushCut', 'swingCut', 'heartDrop', 'heartTake', 'seeker', 'birds', 'splash', 'mirror', 'fed', 'fedEye', 'solved',
    'chest', 'waveClear', 'wake', 'tired', 'stone', 'tellBlob', 'tellRaider', 'tellTusker', 'tellWarden', 'strikeBlob',
    'strikeRaider', 'strikeTusker', 'strikeWarden', 'hitBlob', 'hitRaider', 'hitWarden', 'cloak'],
  // The Keeper's arsenal (src/arsenal.js).
  // Its crowd speaks with shade sounds; its waves end as the meadow's do.
  // The guardian speaks with the meadow Warden's stone voice; the King has the Shadow's voice.
  vigil: ['sword*', 'spear*', 'hammer*', 'plunge*', 'dawn*', 'shade*', 'waveClear', 'shadow*', 'thunder*', 'door', 'rise',
    'broken', 'slam', 'sweep', 'sweepTell', 'lastTell', 'lastBlow', 'stone', 'tired', 'tellWarden', 'strikeWarden', 'hitWarden',
    'glint*', 'crumble', 'dark'],
  // Tavi's fight on the isle: the weapons he wins back, the glints, the counter, the finish, the guardians.
  isle: ['sword*', 'spear*', 'hammer*', 'plunge*', 'dawn*', 'glintWhite', 'glintViolet', 'counterClang', 'finishBlow', 'aftershock',
    'guardianShift', 'guardianWake', 'grow', 'toy*',
    // Who speaks on the isle, the card of a fall and a new page of the book: they load with the isle only.
    'voice*', 'slap', 'page',
    // The meadow as the isle's first part (isle-meadow): its bushes, hearts, chest and secrets, birds and water, its
    // puzzle, and its foes, who speak with the old meadow's blob, raider and tusker sounds.
    'bushCut', 'swingCut', 'heartDrop', 'heartTake', 'seeker', 'birds', 'splash', 'mirror', 'fed', 'fedEye', 'solved',
    'chest', 'waveClear', 'stone', 'tellBlob', 'tellRaider', 'tellTusker', 'strikeBlob', 'strikeRaider', 'strikeTusker',
    'hitBlob', 'hitRaider', 'wake', 'tired', 'tellWarden', 'strikeWarden', 'hitWarden',
    // Its folk, the Hearth's bell in the wind and the gulls.
    'bees', 'hive', 'goatBleat', 'goatButt', 'goatBell', 'nibWave', 'nibGone', 'bell', 'gulls', 'fireBreath', 'fireTake', 'waveWind']
};
// The lab's yard plays with the isle's sounds.
PLACES.yard = PLACES.isle;

const rules = Object.entries(PLACES).flatMap(([place, names]) => names.map(name => name.endsWith('*')
  ? { place, test: sound => sound.startsWith(name.slice(0, -1)) }
  : { place, test: sound => sound === name }));
// Loops (ambience, its noise, the score's parts) stay: they are heard across places, and a pattern must not catch them.
const loops = new Set([AMBIENCE_NOISE, ...layers, ...Object.keys(PARTS)]);
/**
 * A loop only some places ask for (a scene with `rain` above 0): it loads there and nowhere else. No place asks for
 * rain now (the vigil's night is dry, the isle's hours too), so its recording waits in the repository for a stormy one.
 */
export const ASKED = { rain: [] };
const cache = new Map();

/** The places a sound belongs to; empty for a sound heard everywhere. */
export function placesOf(name) {
  if (!cache.has(name)) cache.set(name, Object.hasOwn(ASKED, name) ? (ASKED[name].length ? ASKED[name] : ['nowhere'])
    : loops.has(name) ? [] : [...new Set(rules.filter(rule => rule.test(name)).map(rule => rule.place))]);
  return cache.get(name);
}

/** Whether a sound may live in memory while the game is in `place` (undefined: no place yet). */
export function belongs(name, place) {
  const places = placesOf(name);
  return !places.length || places.includes(place);
}
