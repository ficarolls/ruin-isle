import { AMBIENCE_NOISE, layers } from './engine.js';
import { PARTS } from './score.js';

const HAND = ['thunder0', 'huntRoar', 'huntRise', 'huntCrumble'];
const SHADES = ['shadeTell', 'shadeStrike', 'shadeHit', 'shadeKill'];
// Crossing the bridge keeps Tavi's whole fight, the crowd, the fall card and the book.
const FIGHT = ['sword*', 'spear*', 'hammer*', 'plunge*', 'dawn*', 'glintWhite', 'glintViolet', 'counterClang',
  'finishBlow', 'aftershock', 'guardianShift', 'guardianWake', 'cloak', 'slap', 'page', 'waveClear', 'stone',
  'wake', 'tired', 'tellWarden', 'strikeWarden', 'hitWarden', 'slam', ...SHADES];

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
  // Kneeling uses the second Shadow grunt with the slam, even after a clean dodge.
  summit: [...FIGHT, 'shadowHurt1', 'voiceFlick*', 'voiceTavi*', 'voiceHalden*', 'voiceOrrin*', 'voiceKing*', 'voiceOdd*',
    'voicePip', 'voiceDorn', 'voiceMirel'],
  isle: [...FIGHT, 'grow', 'toy*', 'voice*',
    // The meadow as the isle's first part (isle-meadow): its bushes, hearts, chest and secrets, birds and water, its
    // puzzle, and its foes, who speak with the old meadow's blob, raider and tusker sounds.
    'bushCut', 'swingCut', 'heartDrop', 'heartTake', 'seeker', 'birds', 'splash', 'mirror', 'fed', 'fedEye', 'solved',
    'chest', 'tellBlob', 'tellRaider', 'tellTusker', 'strikeBlob', 'strikeRaider', 'strikeTusker', 'hitBlob', 'hitRaider',
    // Its folk, the Hearth's bell in the wind and the gulls.
    'bees', 'hive', 'goatBleat', 'goatButt', 'goatBell', 'nibWave', 'nibGone', 'bell', 'gulls', 'fireBreath', 'fireTake', 'waveWind',
    'shadowHurt*',
    ...HAND,
    // The shore's bells and its sea going out (isle-shore).
    'shoreBell*', 'surge']
};
// The lab's yard plays with the isle's sounds.
PLACES.yard = PLACES.isle;

/**
 * Inside the isle, the sounds of one part: they live while the hero is in that part or near it (where.js says which
 * parts are near) and leave memory a while after he has gone. A name in none of these lists is the whole isle's: the
 * hero's blows, steps and voices, the guardians, fire, the ambience. `court` is the meadow's court, where the only
 * fight scene plays its parts; `fire` is near a fire still cold (where.js); `none` is never heard on the isle (the
 * King's score). Which part plays what is found
 * by letting every part's bots play (test/sound-parts.test.js); a cue played in a part whose list lacks it fails there.
 */
// The hand can begin on the very tick he crosses the line. Keep the same set on both sides of every exit,
// including in the village after the sounds of the road have left memory.
const HUNT = [...HAND, 'slam', 'shadowHurt0', 'shadowHurt1', 'toyHiss'];
export const ISLE_PARTS = {
  meadow: ['bushCut', 'swingCut', 'seeker', 'birds', 'mirror', 'fed', 'fedEye', 'solved', 'tellBlob', 'tellRaider', 'tellTusker',
    'strikeBlob', 'strikeRaider', 'strikeTusker', 'hitBlob', 'hitRaider', 'bees', 'hive', 'goatBleat', 'goatButt', 'goatBell',
    'nibWave', 'nibGone', 'waveWind', 'toyPot*'],
  // Near a fire still cold, and over the title and the shore scene: the films of a fire taking play the theme.
  fire: ['theme'],
  court: ['drone', 'drum', 'pulse'],
  // The village's folk (game/isle-hearth-life): the child and the heart of the family speak only there.
  // A loaf breaks like leaves and the shut bridge knocks even when no forest sounds linger.
  hearth: ['toyPot*', 'toyLeaves*', 'toyKnock0', 'voiceChild*', 'voiceHeart*', ...HUNT],
  forest: ['toyLaunch', 'toyCatch', 'toyKnock*', 'toyGrass*', 'toyClang', 'toyLeaves*', ...SHADES, ...HUNT],
  cave: ['toyGlass*', 'toyGlow', 'toyChime', 'toyBoom', 'toyRope*', 'toyClack', 'toyClang', ...SHADES, ...HUNT],
  shore: ['nibWave', 'nibGone', 'toyCannon', 'toyClang', 'toyBoom', ...SHADES, ...HUNT, 'shoreBell*', 'surge'],
  terrace: ['tellRaider', 'strikeRaider', 'hitRaider'],
  none: ['shadow']
};
/** The levels whose sounds are kept by part: the parts' names are those of `ISLE_PARTS`. */
export const BY_PART = new Set(['isle']);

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

const partRules = Object.entries(ISLE_PARTS).flatMap(([part, names]) => names.map(name => name.endsWith('*')
  ? { part, test: sound => sound.startsWith(name.slice(0, -1)) }
  : { part, test: sound => sound === name }));
const partCache = new Map();

/** The parts of the isle a sound belongs to; empty for one the whole isle keeps. */
export function partsOf(name) {
  if (!partCache.has(name)) partCache.set(name, [...new Set(partRules.filter(rule => rule.test(name)).map(rule => rule.part))]);
  return partCache.get(name);
}

/**
 * Whether a sound may live in memory while the game is in `place` (undefined: no place yet). `parts`: on a level kept
 * by part, the set of parts the hero is in or near; left out, every part counts (a tool, a test, the yard).
 */
export function belongs(name, place, parts) {
  const places = placesOf(name);
  if (places.length && !places.includes(place)) return false;
  if (!parts || !BY_PART.has(place)) return true;
  const own = partsOf(name);
  return !own.length || own.some(part => parts.has(part));
}
