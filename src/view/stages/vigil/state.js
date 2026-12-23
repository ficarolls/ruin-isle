import { awake, GUARDIAN } from "../../../levels/vigil/land.js";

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
  const struck = Array.from({ length: cracks.length }, () => ({ x: 0, z: 0, r: 0, at: -Infinity }));
  let slot = 0;
  return {
    reset() { slot = 0; for (const m of struck) m.at = -Infinity; for (const c of cracks) c.set(0, 0, 1, 0); },
    event(e, run) {
      if (e.type === 'strike' && (e.enemyType === 'colossus' && e.move === 'stomp' || e.enemyType === 'shadow' && e.move === 'pillars')) {
        const mark = struck[slot++ % struck.length];
        mark.x = e.x; mark.z = e.z; mark.r = e.r; mark.at = run.tick;
      }
    },
    update(run) {
      let count = 0;
      if (run.stepName === 'colossus' || run.stepName === 'king') {
        for (const m of run.marks) {
          if (count === cracks.length) break;
          if (m.done || m.kind !== 'circle') continue;
          const e = run.enemies.find(e => e.id === m.enemyId);
          if (!(e?.type === 'colossus' && e.move === 'stomp' || e?.type === 'shadow' && m.move === 'pillars')) continue;
          const k = Math.max(0, Math.min(1, 1 - (m.due - run.tick) / m.total));
          cracks[count++].set(m.x, m.z, m.r, .12 + .88 * k * k);
        }
        for (let i = 0; i < struck.length && count < cracks.length; i++) {
          const m = struck[(slot + i) % struck.length], age = run.tick - m.at;
          if (age < 90) cracks[count++].set(m.x, m.z, m.r, 1 - age / 90);
        }
      }
      while (count < cracks.length) cracks[count++].set(0, 0, 1, 0);
    }
  };
}

// The stage supplies this stone body even after the rules have removed the corpse.
export function makeRuin() {
  const ruin = { type: 'colossus', id: -1, state: 'dead', stateTick: 150, stateTicks: 150,
    x: GUARDIAN.x, z: GUARDIAN.z, px: GUARDIAN.x, pz: GUARDIAN.z, flash: 99 };
  return run => {
    if (!awake(run) || run.enemies.some(e => e.type === 'colossus')) return null;
    ruin.x = ruin.px = run.story.guardian.x ?? GUARDIAN.x;
    ruin.z = ruin.pz = run.story.guardian.z ?? GUARDIAN.z;
    ruin.fx = run.story.guardian.facing?.fx ?? Math.sin(GUARDIAN.yaw);
    ruin.fz = run.story.guardian.facing?.fz ?? Math.cos(GUARDIAN.yaw);
    return ruin;
  };
}
