const circle = (r, on) => ({ kind: 'circle', r, on });
const arc = (r, degrees) => ({ kind: 'sector', r, arc: degrees });
const line = (length, width) => ({ kind: 'line', length, width });
const move = (far, shape, times, glint = 'white', open = 45, near = 0, release) => ({
  far, near, glint, open, paced: false, body: !release, release, hits: times.map(at => ({ at, shape }))
});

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
    rush: move(9, line(11.6, .95), [48], 'violet', 54, 3),
    breath: move(9.5, arc(9.5, 56), [60]),
    pillars: move(12, circle(1.5, 'hero'), [74, 90, 106, 122], 'violet', 72, 0, 52),
    hands: move(7, circle(1.8, 'hero'), [60, 96]),
    spear: move(8, line(8, .8), [54], 'violet', 50, 0, 34),
    smoke: move(4, circle(4), [90], 'violet', 60)
  },
  mark(run, e, shape, hit) {
    if (!['pillars', 'hands'].includes(e.move)) return;
    const offset = e.move === 'hands' ? (hit.at === 60 ? -.8 : .8) : [0, 3, -3, 0][(hit.at - 74) / 16];
    return { x: e.aim.x + offset * e.fz, z: e.aim.z - offset * e.fx, fx: e.fx, fz: e.fz };
  },
  drive(run, e) {
    if (e.move !== 'leap' && e.move !== 'rush') return false;
    const leap = e.move === 'leap', u = Math.min(1, Math.max(0, (e.stateTick - (leap ? 0 : 30)) / (leap ? 50 : 18)));
    e.lift = leap ? 16 * u * (1 - u) : 0;
    e.x = e.from.x + (e.aim.x - e.from.x) * u;
    e.z = e.from.z + (e.aim.z - e.from.z) * u;
    return true;
  }
};
