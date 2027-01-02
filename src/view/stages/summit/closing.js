import { FIRE_PLACE } from '../../../levels/isle/hearth/village.js';
import { BOWL } from '../../../levels/isle/meadow/crag.js';

// The credits use the gameplay hour, water and live island. No extra island load.
const clamp = t => Math.min(1, Math.max(0, t));
function ease(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

export function ending(run) {
  if (run.level !== 'isle' || run.part !== 'hearth' || run.tale?.phase !== 'temple') return null;
  const p = run.parts?.summit;
  return p && (p.step === 'epilogue' || p.step === 'credits') ? p : null;
}

// No lore text. Attribution excerpts from CREDITS.md and the game's own Credits screen.
// Keep the menu Credits and full file intact. Timing in active ticks, no auto-scroll.
const cards = [
  ['Ruin Isle', ''],
  ['Character animation', 'Quaternius'],
  ['Typefaces', 'Ana Sanfelippo · Pablo Impallari\nJuan Pablo del Peral · Huerta Tipográfica'],
  ['Recorded sounds', 'Kenney · Freesound'],
  ['3D engine', 'three.js']
];
export function creditAt(age) {
  const i = Math.min(cards.length - 1, Math.floor(age / 120));
  const [heading, names] = cards[i];
  return { heading, names, opacity: Math.min(ease((age - i * 120) / 12), ease((120 + i * 120 - age) / 14)) };
}

// A line is sampled even if the picture was skipped. A gap, pause or stale
// earlier line cannot turn the lantern back into the table conversation.
export function cues() {
  let step, answer, spark, question, reply, latest;
  function reset() {
    step = answer = spark = question = reply = latest = undefined;
  }
  function spoken(run, name) {
    const p = ending(run);
    if (step !== p?.step) { reset(); step = p?.step; }
    if (step !== 'epilogue' || !name || name === latest) return;
    latest = name;
    const age = p.story.age ?? 0;
    if (name === 'dawnWho' || name === 'dawnWhoHalden') question ??= age;
    if (name === 'dawnTurns') answer ??= age;
    if (name === 'dawnAgain') spark ??= age;
    // A restored answer opens on an already lit speck. Never re-strike the first cue.
    if (name === 'dawnPrettier') { reply ??= age; spark ??= age - 108; }
  }
  function frame(age) {
    // On a resumed answer start with Halden already looking at Tavi.
    const glance = answer != null && question == null ? 1 :
      ease((age - (answer ?? ((question ?? 0) + 195)) + 39) / 36);
    const nod = answer == null ? 0 : Math.sin(Math.PI * clamp((age - answer) / 37));
    // Give the response its full reading time. The last second before
    // the second exchange belongs to the *empty* lamp.
    const dark = spark != null || (age >= 354 && (answer == null || age >= answer + 144));
    return { glance, nod, dark, lit: spark != null, since: age - (spark ?? age),
      answering: answer != null, replyAge: answer == null ? -1 : age - answer,
      asking: question != null && answer == null,
      dim: reply == null ? 0 : ease((age - 671) / 48) };
  }
  return { reset, spoken, frame };
}

// An owed Orrin line can be the very first frame of crown. Hold the
// already-open cage until the original take catches up. The same time
// drives the body in duel.js and the transfer in transfer.js.
export function crownView() {
  let opened = false;
  return {
    reset() { opened = false; },
    spoken(name) {
      if (['orrinWarm', 'orrinDone', 'orrinLong'].includes(name)) opened = true;
    },
    age(run) {
      return run.stepName === 'crown' ? Math.max(run.story.age ?? 0, opened ? 240 : 0) : 0;
    }
  };
}

export function vista({ shot, camera }, age, calm) {
  // The first two cards keep the fire and the smoking roofs. Let the eye
  // rise before it crosses the square, then follow the light across the bay.
  // In portrait the type credits span the far light's path. Linger on
  // the roofs until the names fade, then reach the same last mark.
  const portrait = camera.aspect < 1, linger = portrait ? 42 : 0;
  const t = calm ? 210 : age - linger * ease((age - 210) / 138);
  const back = ease(t / 264), rise = ease((t - 228) / 248);
  const turn = ease((t - 240) / 116), tilt = ease((t - 270) / 132);
  const travel = ease((t - 276) / (324 - linger));
  // In portrait, come from the east so the bakery smoke clears the right edge.
  const startX = portrait ? 5 + 2 * back : -6 + 5 * back;
  const x = FIRE_PLACE.x + startX + (25 - startX) * travel;
  const y = FIRE_PLACE.high + 22 + 7 * back + 30 * rise;
  const z = FIRE_PLACE.z - 30 - 8 * back + 92 * travel;
  shot.at.set(x, y, z);
  shot.lens = portrait ? 65 : 44;

  // Angles rather than a linear target through the cliff. The square
  // sits below the titles, the far column to their right. fireAt() is
  // the player's landing, not the centre or the height of the column.
  const tan = Math.tan(shot.lens * Math.PI / 360);
  const a = Math.atan2(FIRE_PLACE.x - x, FIRE_PLACE.z - z);
  const d = Math.hypot(FIRE_PLACE.x - x, FIRE_PLACE.z - z);
  const down = Math.atan2(y - FIRE_PLACE.high, d) - Math.atan(.29 * tan);
  const side = Math.atan(.69 * Math.min(camera.aspect, 1.9) * tan);
  const b = Math.atan2(BOWL.x - x, BOWL.z - z) + side;
  const range = Math.hypot(BOWL.x - x, BOWL.z - z) * Math.cos(side);
  const end = Math.atan2(y - (BOWL.y + 1.55), range) - Math.atan(.24 * tan);
  const yaw = a + turn * (b - a), pitch = down + tilt * (end - down);
  shot.to.set(x + Math.sin(yaw) * 48, y - Math.tan(pitch) * 48, z + Math.cos(yaw) * 48);
  shot.free = true;
  shot.on = 1;
}
