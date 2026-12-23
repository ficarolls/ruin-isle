// The story controller's tests play every order of the fires, before the parts of those fires are built. They stand
// on an isle where every part is built: the lab's yard and Hearth, and each other part a plain disc far out at sea.
import { LEVELS } from '../src/levels/index.js';
import { grounds } from '../src/levels/ground.js';
import { makeIsle } from '../src/levels/isle/make.js';
import { yardHearth, yardPart } from '../src/levels/isle/yard/index.js';

const disc = (name, x, z) => ({
  name, bounds: { x0: x - 60, x1: x + 60, z0: z - 60, z1: z + 60 },
  land: (px, pz) => Math.hypot(px - x, pz - z) < 30 ? 2 : null, anchor: { x, z, y: 2, fx: 0, fz: -1 }
});

/** Puts that isle in place of the players' one for this file's tests (each test file runs in its own process). */
export function installTaleIsle() {
  const tale = makeIsle({ name: 'isle', first: 'yard', parts: [
    yardPart, yardHearth, disc('meadow', 1000, 0), disc('forest', 1200, 0), disc('cave', 1400, 0), disc('shore', 1600, 0), disc('summit', 1800, 0)
  ] });
  LEVELS.isle = tale;
  grounds.isle = tale;
  return tale;
}
