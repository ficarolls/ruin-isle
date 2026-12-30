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

export function vista(rig, age, calm, fire) {
  const { shot, camera } = rig, portrait = camera.aspect < 1;
  const t = calm ? .52 : ease(age / 600);
  // From above the square towards the south landing and the returning fire.
  shot.at.set(-21 + 46 * t, 29 + 31 * t, -208 + 82 * t);
  shot.lens = portrait ? 65 : 44;
  // Bank out over the water. Keep the tall column to the right of the
  // centre titles, including the still view used with reduced motion.
  const toward = Math.atan2(fire.x - shot.at.x, fire.z - shot.at.z);
  const side = Math.atan(.89 * Math.min(camera.aspect, 1.8) * Math.tan(shot.lens * Math.PI / 360));
  const yaw = .46 + (toward + side - .46) * ease(t * 1.7);
  const distance = 48 + 69 * t;
  shot.to.set(shot.at.x + Math.sin(yaw) * distance, 3 + ((fire.y ?? 46) - 3) * t,
    shot.at.z + Math.cos(yaw) * distance);
  shot.free = true;
  shot.on = 1;
}
