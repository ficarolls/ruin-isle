// The Stone Watcher, the meadow's guardian, on the engine of src/guardian.js. His blows take their reach from his
// model (docs/architecture.md, isle-cast's table): the fist 3.5 m ahead, the sweep 3.65 m low round him, three
// stones, the column he tears out as a club along a line of 4 to 7.5 m, a shoulder charge. Three parts:
//   1 fist, sweep, three stones;
//   2 he tears out a column and fights with it, and his club throws the court's columns down: lure him under one;
//   3 he throws the court's west wall down, behind it the cliff and the sea at dawn: the fight goes on at the edge.
// He never dies: at zero he wakes, and kneels, and knows the hero. Wind-up is the lever of his difficulty
// (docs/testing.md): `skilled` should win 45-70 % of fights, `careful` all, `masher` 1 in 20 at most.

/** All his wind-ups times this: the one number to tune him by (see test/isle-meadow-fight.test.js and fights). */
export const WIND = 1.15;
const at = n => Math.round(n * WIND);

// Plain data: the engine registers it (make.js `bindIsle`), so this file needs nothing of the rules.
export const WATCHER = {
  name: 'watcher', hp: 1560, radius: 1.3, speed: 2.4, tall: 5.4, tire: 3, rest: 115, shift: 130, recover: 28,
  armor: .15, vulnerable: 1.35, leash: 16,
  parts: [
    { below: 1, moves: ['fist', 'sweep', 'stones'] },
    { below: 2 / 3, moves: ['fist', 'club', 'smash', 'stones'], enter: 'column' },
    { below: 1 / 3, moves: ['fist', 'club', 'charge', 'quake'], enter: 'wall', extra: 'sweep' }
  ],
  moves: {
    // White: a counter answers it. Violet: only a roll or a jump gets out.
    fist: { near: 0, far: 3.4, glint: 'white', open: 40, step: .7, hits: [{ at: at(38), shape: { kind: 'sector', r: 3.5, arc: 90 } }] },
    sweep: { near: 0, far: 3.6, glint: 'violet', hits: [{ at: at(44), shape: { kind: 'circle', r: 3.65, low: true } }] },
    stones: { near: 2.6, far: 10, glint: 'white', hits: [48, 66, 84].map(n => ({ at: at(n), shape: { kind: 'circle', r: 1.15, on: 'hero' } })) },
    // The column as a club: a long line to the side he swings, white, so a counter can meet it.
    // A club blow leads into the smash when it misses: one more link in the second part.
    club: { near: 2, far: 7.2, glint: 'white', open: 36, then: ['smash'], hits: [{ at: at(46), shape: { kind: 'line', length: 7.5, width: 1.3 } }] },
    // Down with it overhead: violet, it shakes the ground round where it falls.
    smash: { near: 0, far: 5.5, glint: 'violet', open: 50, hits: [{ at: at(54), shape: { kind: 'circle', r: 2.6, ahead: 3.6 } }] },
    charge: { near: 2.4, far: 11, glint: 'violet', open: 60, step: 6, weight: 2, hits: [{ at: at(42), shape: { kind: 'line', length: 8, width: 1.4 } }] },
    quake: { near: 0, far: 5, glint: 'violet', open: 70, hits: [{ at: at(56), shape: { kind: 'circle', r: 4.8 } }] }
  }
};

/** The moves of his that swing the column: they throw down the court's columns they touch. */
export const CLUBS = new Set(['club', 'smash']);
