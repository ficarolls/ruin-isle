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
  return {
    king, xAxis, zAxis, gap, hero: { yaw, sheathed: true },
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
