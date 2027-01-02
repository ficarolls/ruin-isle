// The eye behind a hero at the houses' doors on the Hearth: the eaves of a low porch never press it onto his head.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCamera } from '../src/camera.js';
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { hearthView } from '../src/view/stages/isle/hearth/index.js';
import { createRun, step } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { HOUSES } from '../src/levels/isle/hearth/village.js';
import { SHELLS, out } from '../src/levels/isle/hearth/shell.js';

const isle = LEVELS.isle, eye = eyeFor(isle, [hearthView]);

for (const size of [[1280, 720], [390, 844]]) test(`the eye keeps its distance at every house's door, ${size.join('x')}`, () => {
  HOUSES.forEach((h, n) => {
    const shell = SHELLS[n], stair = shell.stairs.at(-1), door = shell.door ?? { a: stair ? (stair.a0 + stair.a1) / 2 : 0, f: h.d / 2 };
    const run = createRun({ level: 'isle', seed: 1 });
    Object.assign(run.tale, { phase: 'isle' });
    run.lit = ['meadow'];
    run.stepName = 'free';
    isle.goTo(run, 'hearth', []);
    const from = out(h, door.a, door.f + 9), to = out(h, door.a, door.f), y = isle.land(from.x, from.z);
    const d = Math.hypot(to.x - from.x, to.z - from.z), x = (to.x - from.x) / d, z = (to.z - from.z) / d, { hero } = run;
    Object.assign(hero, { x: from.x, z: from.z, y, px: from.x, pz: from.z, py: y, top: y, on: 0, air: 0, fx: x, fz: z, vx: 0, vz: 0, vy: 0 });
    const rig = createCamera();
    rig.resize(...size);
    rig.place(eye, (px, pz) => floor(run, px, pz, hero.y + .6)?.y ?? null);
    rig.reset(hero);
    for (let i = 0; i < 240; i++) {
      step(run, { x, z });
      rig.update(run, hero.x, hero.y, hero.z, 1 / 60, false);
      const p = rig.camera.position, gap = Math.hypot(p.x - hero.x, p.y - hero.y - 1.2, p.z - hero.z);
      assert.ok(gap > 3.5, `house ${n} (${h.kind}), tick ${i}: the eye ${gap.toFixed(2)} m from him`);
      assert.ok(!eye.blocked(p.x, p.y, p.z, run), `house ${n} (${h.kind}), tick ${i}: the eye inside something`);
    }
  });
});
