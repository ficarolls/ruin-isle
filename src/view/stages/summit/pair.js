import { MathUtils } from 'three';
import { gifts } from '../../../levels/summit/choice.js';
import { at } from '../../../levels/summit/route.js';
import { land } from '../../../levels/summit/index.js';

// The same clear part of the roof for a last strike at the wall and for
// Continue. The voices can keep this shot alive into the dawn step.
const landing = { x: 0, y: land(0, at.let), z: at.let };
const lines = gifts.map(name => 'let' + name);

// Once all four inputs have landed the speech can still be several lines
// behind. Keep the pair in view until the actual question, even when the
// simulation has already begun dawn. Age also works with no spoken cues.
export function handover() {
  let cue, echoAt, cloakAt, morning, beforeCloak;
  function reset() {
    cue = echoAt = cloakAt = undefined;
    morning = false;
    beforeCloak = 0;
  }
  reset();
  return {
    reset,
    skip() { morning = true; },
    spoken(name) {
      if (name === 'dawnFunny' || name === 'dawnLantern') morning = true;
      if (name && name !== cue) { cue = name; echoAt = undefined; }
    },
    frame(run) {
      const { stepName, story } = run;
      const dawn = stepName === 'dawn';
      if (!dawn && stepName !== 'let') { reset(); return null; }
      const age = story.age ?? 0;
      const now = age + (dawn ? 240 : 0);
      const debt = story.speech ?? 0;
      // Skip settles the debt immediately. A late view can reconstruct
      // the last 165 ticks (the cloak) from a checkpoint alone.
      const echo = lines.indexOf(cue);
      const inSpeech = echo !== -1 || cue === 'letCloak';
      if (dawn && (morning || age >= debt + (inSpeech ? 165 : 0))) {
        morning = true;
        return null;
      }
      if (story.n < 4) beforeCloak = age;
      const clock = story.n < 4 ? age : now + beforeCloak;
      echoAt ??= clock;
      if (cue === 'letCloak') cloakAt ??= now;
      const start = cloakAt ?? (dawn ? 240 + debt - 165 : debt) + (echo < 0 ? 0 : 165);
      return { age: now, cloth: Math.max(0, now - start), echo, echoAge: clock - echoAt };
    }
  };
}

// From the lantern on Tavi's belt to Orrin's cage, in the pair's frame.
export function flight(age) {
  const rise = MathUtils.smoothstep(age, 0, 38);
  const fly = MathUtils.smoothstep(age, 132, 200);
  return {
    x: .19 + .39 * rise + 1.7 * fly,
    y: .83 + 1.16 * rise - 1.05 * fly + 1.96 * Math.sin(Math.PI * fly),
    z: .28 + .55 * rise + .68 * Math.sin(Math.PI * fly),
    size: (.16 + .53 * rise) * (1 - .88 * MathUtils.smoothstep(fly, .75, 1))
  };
}

// A cut, not a pan across the arena. The actor playing the defeated guardian
// kneels next to Tavi, even on Continue when there is no enemy in the run.
export function pairFor(run, plan) {
  const king = run.stepName === 'lantern' || run.stepName === 'crown';
  if (!king && run.stepName !== 'let' && run.stepName !== 'dawn') return null;
  const h = !king && plan ? landing : run.hero, z = king ? 0 : -58;
  const dx = -h.x, dz = z - h.z;
  const d = Math.hypot(dx, dz), gap = king ? 2.8 : 2.38;
  const xAxis = d < gap ? 1 : dx / d, zAxis = d < gap ? 0 : dz / d;
  const yaw = Math.atan2(xAxis, zAxis);
  const hero = { yaw, sheathed: true };
  return {
    king, xAxis, zAxis, gap, hero, gifts: plan, origin: { x: h.x, y: h.y, z: h.z },
    other: { x: h.x + gap * xAxis, y: h.y, z: h.z + gap * zAxis, yaw: yaw + Math.PI }
  };
}

export function framePair(pair, rig) {
  const { king, xAxis, zAxis, gap, other } = pair;
  const { shot, camera } = rig;
  // Keep the hands between the prompt above and the subtitles below.
  const width = king ? 5.48 : 4.6;
  const height = Math.max(king ? 11.35 : 7.6, width / camera.aspect);
  const range = height / (2 * Math.tan(Math.PI / 9));
  const centre = gap * (king ? .42 : .5);
  shot.to.set(other.x - xAxis * centre, other.y + (king ? 1.36 : 1.04), other.z - zAxis * centre);
  shot.at.set(shot.to.x - range * zAxis, shot.to.y + range * .18, shot.to.z + range * xAxis);
  shot.free = true;
  shot.lens = 40;
  shot.on = 1;
}
