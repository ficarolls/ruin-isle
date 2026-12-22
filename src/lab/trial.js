// A plain test guardian of three parts for the engine of guardian.js: no place's story, only its moves.
// It proves the engine in node tests and in `npm run fights` until the isle's yard and the Stone Watcher stand.
import { defineGuardian } from '../guardian.js';

const ring = (at, r) => ({ at, shape: { kind: 'circle', r } });

export const TRIAL = defineGuardian({
  name: 'trial', hp: 420, radius: 1, speed: 2.6, tall: 2.6, tire: 3, rest: 90, shift: 120, recover: 26, armor: .3,
  parts: [
    { below: 1, moves: ['fist', 'sweep'] },
    { below: 2 / 3, moves: ['fist', 'sweep', 'hop', 'stones'], enter: 'rise' },
    { below: 1 / 3, moves: ['fist', 'hop', 'stones', 'rush', 'quake'], enter: 'wall', extra: 'sweep' }
  ],
  moves: {
    // White: a counter answers it. Violet: only a roll or a jump gets out.
    fist: { near: 0, far: 3, glint: 'white', open: 40, step: .6, hits: [{ at: 40, shape: { kind: 'sector', r: 3, arc: 100 } }] },
    sweep: { near: 0, far: 3.4, glint: 'violet', hits: [{ at: 48, shape: { kind: 'circle', r: 3.4, low: true } }] },
    // A shove and a leap back: from there it throws stones or rushes.
    hop: { near: 0, far: 3, glint: 'white', step: -5, recover: 6, then: ['rush', 'stones'], hits: [{ at: 30, shape: { kind: 'circle', r: 2.2 } }] },
    stones: { near: 2.5, far: 9, glint: 'white', hits: [52, 72, 92].map(at => ({ at, shape: { kind: 'circle', r: 1.1, on: 'hero' } })) },
    rush: { near: 4, far: 10, glint: 'violet', open: 60, hits: [{ at: 46, shape: { kind: 'line', length: 7, width: .9 } }] },
    quake: { near: 0, far: 5, glint: 'violet', open: 70, hits: [ring(62, 4.6)] }
  }
});
