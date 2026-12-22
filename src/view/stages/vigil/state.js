// What the picture of the vigil shows of a run: plain functions of its state, so a run begun at any step looks right.

/** Which guardians stand near the eye (full shape) and which far (light shape); the one that woke is in neither. */
export function layStatues(statues, at, up, guardian, reach = 26) {
  const near = [], far = [];
  statues.forEach((s, i) => {
    if (up && i === guardian) return;
    (Math.hypot(s.x - at.x, s.z - at.z) < reach ? near : far).push(i);
  });
  return { near, far };
}

/** The pillars as shown move towards run.story.pillars: a dying one sinks within `fade` seconds. */
export function easePillars(shown, run, dt, fade = 1.1) {
  for (let i = 0; i < shown.length; i++) {
    const want = run.story?.pillars?.[i] ?? 1, gap = want - shown[i];
    shown[i] += Math.sign(gap) * Math.min(Math.abs(gap), dt / fade);
  }
  return shown;
}
