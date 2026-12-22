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

/** Pending blows light the stone itself. Only impacts leave cracks behind when a cast is cancelled. */
export function makeFightCracks(cracks) {
  const struck = [];
  return {
    reset() { struck.length = 0; for (const c of cracks) c.set(0, 0, 1, 0); },
    event(e, run) {
      if (e.type === 'strike' && (e.enemyType === 'colossus' || e.enemyType === 'shadow' && e.move === 'pillars')) {
        struck.push({ x: e.x, z: e.z, r: e.r, at: run.tick });
        if (struck.length > cracks.length) struck.shift();
      }
    },
    update(run) {
      const pending = [];
      for (const m of run.marks) {
        const e = run.enemies.find(e => e.id === m.enemyId);
        if (m.done || m.kind !== 'circle' || !(e?.type === 'colossus' || e?.type === 'shadow' && e.move === 'pillars')) continue;
        const k = Math.max(0, Math.min(1, 1 - (m.due - run.tick) / m.total));
        pending.push({ ...m, glow: .12 + .88 * k * k });
      }
      for (let i = struck.length - 1; i >= 0; i--) if (run.tick - struck[i].at >= 90) struck.splice(i, 1);
      const shown = [...pending, ...struck.map(m => ({ ...m, glow: 1 - (run.tick - m.at) / 90 }))];
      cracks.forEach((c, i) => {
        const m = shown[i];
        if (m) c.set(m.x, m.z, m.r, m.glow);
        else c.set(0, 0, 1, 0);
      });
    }
  };
}
