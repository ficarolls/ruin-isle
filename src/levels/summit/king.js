const circle = (r, on) => ({ kind: 'circle', r, on });
const arc = (r, degrees) => ({ kind: 'sector', r, arc: degrees });
const line = (length, width) => ({ kind: 'line', length, width });
const move = (far, shape, times, glint = 'white', open = 45, near = 0, release) => ({
  far, near, glint, open, paced: false, body: !release, release, hits: times.map(at => ({ at, shape }))
});

// The square ends at the stairs and the bridge. Stop the body before
// its rim or a seal, even when Tavi is already on his way over the edge.
function rush(run, e) {
  const { x, z, fx, fz, radius, aim } = e;
  const { step, short, claw } = run.tuning.shadow.rush;
  const far = Math.min(step, Math.hypot(aim.x - x, aim.z - z) - short);
  let go = 0;
  for (let d = .1; d <= far + 1e-9; d += .1) {
    const px = x + fx * d, pz = z + fz * d;
    if (Math.max(Math.abs(px), Math.abs(pz)) + radius > 15 ||
        run.solids.some(b => b.name === 'seal' && Math.abs(pz - b.z) <= radius + b.hz)) break;
    go = d;
  }
  e.to = { x: x + fx * go, z: z + fz * go };
  return { x, z, fx, fz, length: go + claw };
}

export const king = {
  name: 'king', hp: 1080, radius: 1.6, tall: 4, armor: .12, speed: 3.2, shift: 90, rest: 78,
  parts: [
    { moves: ['claws', 'wave', 'leap'] },
    { below: 2 / 3, moves: ['rush', 'breath', 'pillars', 'hands'] },
    { below: 1 / 3, moves: ['spear', 'smoke', 'claws', 'hands'] }
  ],
  moves: {
    claws: { ...move(4, arc(3.5, 140), [42, 70]), hits: [{ at: 42, shape: arc(3.5, 140) },
      { at: 70, shape: arc(3.5, 140) }, { at: 106, shape: circle(2.6) }] },
    wave: move(9, { ...circle(9), low: true }, [50], 'violet', 54, 0, 32),
    leap: move(10, circle(2.8, 'hero'), [50], 'violet', 55, 4),
    rush: move(9, line(0, .95), [48], 'violet', 54, 3),
    breath: move(9.5, arc(9.5, 56), [60]),
    pillars: move(12, circle(1.5, 'hero'), [74, 90, 106, 122], 'violet', 72, 0, 52),
    hands: move(7, circle(1.8, 'hero'), [60, 96]),
    spear: move(8, line(8, .8), [54], 'violet', 50, 0, 34),
    smoke: move(4, circle(4), [90], 'violet', 60)
  },
  mark(run, e, shape, hit) {
    if (e.move === 'rush') return rush(run, e);
    if (!['pillars', 'hands'].includes(e.move)) return;
    const offset = e.move === 'hands' ? (hit.at === 60 ? -.8 : .8) : [0, 3, -3, 0][(hit.at - 74) / 16];
    return { x: e.aim.x + offset * e.fz, z: e.aim.z - offset * e.fx, fx: e.fx, fz: e.fz };
  },
  drive(run, e) {
    if (e.move !== 'leap' && e.move !== 'rush') return false;
    const leap = e.move === 'leap', to = leap ? e.aim : e.to;
    // As in the prologue: smoke only in flight (+39..47), solid at +48.
    const u = Math.min(1, Math.max(0, leap ? e.stateTick / 50 : (e.stateTick / 48 - .8) / .2));
    e.airy = !leap && u > 0 && e.stateTick < 48;
    e.lift = leap ? 16 * u * (1 - u) : 0;
    e.x = e.from.x + (to.x - e.from.x) * u;
    e.z = e.from.z + (to.z - e.from.z) * u;
    return true;
  }
};
