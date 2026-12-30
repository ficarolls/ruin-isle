import { MathUtils } from 'three';

// Move the actual light from Tavi's belt. The hero owns the door and
// reseats Flick when this pose ends, including on Skip.
export function flight(age) {
  const rise = MathUtils.smoothstep(age, 0, 38);
  const fly = MathUtils.smoothstep(age, 132, 200);
  return {
    x: .19 + .25 * rise + 1.84 * fly,
    y: .83 + .58 * rise - .47 * fly + .52 * Math.sin(Math.PI * fly),
    z: .28 + .25 * rise + .3 * fly,
    size: (.16 + .29 * rise) * (1 - .92 * fly)
  };
}

// A cut, not a pan across the arena. The actor playing the defeated guardian
// kneels next to Tavi, even on Continue when there is no enemy in the run.
export function pairFor(run) {
  const king = run.stepName === 'lantern' || run.stepName === 'crown';
  if (!king && run.stepName !== 'let' && run.stepName !== 'dawn') return null;
  const h = run.hero, z = king ? 0 : -58;
  const dx = -h.x, dz = z - h.z;
  const d = Math.hypot(dx, dz), gap = king ? 2.8 : 2.38;
  const xAxis = d < gap ? 1 : dx / d, zAxis = d < gap ? 0 : dz / d;
  const yaw = Math.atan2(xAxis, zAxis);
  const hero = { yaw, sheathed: true };
  if (run.stepName === 'crown' && (run.story.age ?? 0) < 200) {
    const p = flight(run.story.age ?? 0);
    hero.flick = { x: h.x + p.x * xAxis - p.z * zAxis, y: h.y + p.y,
      z: h.z + p.x * zAxis + p.z * xAxis, size: p.size, clip: 'Sad',
      look: { x: h.x, y: h.y + 1.4, z: h.z } };
  } else if (run.stepName === 'let') {
    hero.look = { raise: Math.min(1, (run.buffer.holdTicks ?? 0) / 30), cape: run.story.n < 4 };
  }
  return {
    king, xAxis, zAxis, gap, hero,
    other: { x: h.x + gap * xAxis, y: h.y, z: h.z + gap * zAxis, yaw: yaw + Math.PI }
  };
}

export function framePair(pair, rig) {
  const { king, xAxis, zAxis, gap, other } = pair;
  const { shot, camera } = rig;
  // Keep the hands between the prompt above and the subtitles below.
  const width = king ? 6.2 : 4.6;
  const height = Math.max(king ? 11.8 : 7.6, width / camera.aspect);
  const range = height / (2 * Math.tan(Math.PI / 9));
  const centre = gap * (king ? .42 : .5);
  shot.to.set(other.x - xAxis * centre, other.y + (king ? 1.1 : 1.04), other.z - zAxis * centre);
  shot.at.set(shot.to.x - range * zAxis, shot.to.y + range * .18, shot.to.z + range * xAxis);
  shot.free = true;
  shot.lens = 40;
  shot.on = 1;
}
