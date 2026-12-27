// The forest's eye pressed against a giant (src/camera.js swingTight, asked by the forest's picture): it turns aside to
// a free line beside him and keeps that side (no rocking between two nearly equal rooms), it never fights a turning
// hand, and it never curves a walk (the yaw holds while he walks).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCamera } from '../src/camera.js';
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { forestView } from '../src/view/stages/isle/forest/index.js';
import { createRun, step } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { GIANTS, trunkWall } from '../src/levels/isle/forest/land.js';
import { outside } from '../src/levels/isle/forest/rooms.js';

const isle = LEVELS.isle, eye = eyeFor(isle, [forestView]);

function forestRun() {
  const run = createRun({ level: 'isle', seed: 7 });
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  run.powers.spear = true;
  isle.goTo(run, 'forest', []);
  return run;
}
/** The hero with his back to a big giant inside a room, facing away from it: the plain eye's place is in its bark. */
function againstGiant(run) {
  const [x, z, r] = GIANTS.filter(([gx, gz, gr]) => outside(gx, gz) === 0 && gr > 1.8).sort((a, b) => b[2] - a[2])[0];
  // Out from the trunk toward the room's most open side.
  let best = null;
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * 2 * Math.PI, d = trunkWall(r) + .45, hx = x + Math.cos(a) * d, hz = z + Math.sin(a) * d;
    const room = outside(hx + Math.cos(a) * 4, hz + Math.sin(a) * 4);
    if (room === 0 && (!best || Math.abs(a - Math.PI) < Math.abs(best.a - Math.PI))) best = { a, hx, hz };
  }
  const { a, hx, hz } = best, y = floor(run, hx, hz, 100).y;
  Object.assign(run.hero, { x: hx, z: hz, y, px: hx, pz: hz, py: y, fx: Math.cos(a), fz: Math.sin(a), vx: 0, vz: 0, vy: 0, air: 0, top: y, state: 'move', stateTick: 0 });
  return { x, z, r, a };
}
function rig(run) {
  const r = createCamera();
  r.resize(1280, 720);
  r.place(eye, (x, z) => floor(run, x, z, run.hero.y + .6)?.y ?? null);
  r.reset(run.hero);
  return r;
}
const tick = (run, r, order = {}) => { step(run, order); const h = run.hero; r.update(run, h.x, h.y, h.z, 1 / 60, false); };

test('pressed against a giant the forest eye turns aside to a free line and keeps its side: no rocking', () => {
  const run = forestRun(), r = rig(run);
  againstGiant(run);
  r.reset(run.hero);
  const yaws = [];
  for (let i = 0; i < 180; i++) { tick(run, r); yaws.push(r.yaw); }
  let turns = 0, last = 0;
  for (let i = 1; i < yaws.length; i++) {
    const d = Math.atan2(Math.sin(yaws[i] - yaws[i - 1]), Math.cos(yaws[i] - yaws[i - 1]));
    if (Math.abs(d) < 1e-4) continue;
    if (last && Math.sign(d) !== last) turns++;
    last = Math.sign(d);
  }
  assert.ok(turns <= 1, `the eye's yaw changed direction ${turns} times in 3 s`);
  const c = r.camera.position, h = run.hero;
  assert.ok(!eye.blocked(c.x, c.y, c.z, run), `the eye stands inside something at ${c.toArray().map(v => v.toFixed(2))}`);
  assert.ok(Math.hypot(c.x - h.x, c.y - h.y - 1.35, c.z - h.z) > 2.5, 'the eye stands in his head, not on a free line beside him');
});

test('a hand that turns the eye against a giant is never fought: the yaw moves by the hand alone', () => {
  const run = forestRun(), r = rig(run);
  againstGiant(run);
  r.reset(run.hero);
  for (let i = 0; i < 30; i++) tick(run, r);
  const from = r.yaw;
  for (let i = 0; i < 120; i++) { r.turn(.004, 0); tick(run, r); }
  const moved = Math.atan2(Math.sin(r.yaw - from), Math.cos(r.yaw - from));
  assert.ok(Math.abs(moved + .48) < .05, `the yaw moved ${moved.toFixed(3)} rad under a hand of -0.48`);
});

test('walking along a giant the forest eye turns as it would without swingTight: a held way is not curved by it', () => {
  const walk = () => {
    const run = forestRun(), r = rig(run);
    const { a } = againstGiant(run);
    r.reset(run.hero);
    const along = { x: -Math.sin(a), z: Math.cos(a) }, yaws = [], from = r.yaw;
    // the yaw's change since he set off (before it, standing, the eye may turn aside: that is its job)
    for (let i = 0; i < 90; i++) { tick(run, r, along); yaws.push(Math.atan2(Math.sin(r.yaw - from), Math.cos(r.yaw - from))); }
    return { yaws, at: [run.hero.x, run.hero.z] };
  };
  const withIt = walk(), keep = forestView.swingTight;
  forestView.swingTight = undefined;
  let without;
  try { without = walk(); } finally { forestView.swingTight = keep; }
  const most = Math.max(...withIt.yaws.map((y, i) => Math.abs(y - without.yaws[i])));
  assert.ok(most < .02, `with swingTight the yaw differed by up to ${most.toFixed(3)} rad while he walked`);
  
});
