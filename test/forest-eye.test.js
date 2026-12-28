// (Each test starts as a place does, with the eye set down at his head: its first half second is the settle, where a cut
// is allowed; it is measured from then on.)
// The forest's eye pressed against a giant (src/camera.js swingTight, asked by the forest's picture): it turns aside to
// a free line beside him and keeps that side (no rocking between two nearly equal rooms), it never fights a turning
// hand, and it never curves a walk (the yaw holds while he walks).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCamera } from '../src/camera.js';
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { forestView } from '../src/view/stages/isle/forest/index.js';
import { createRun, step } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { GIANTS, trunkWall } from '../src/levels/isle/forest/land.js';
import { outside } from '../src/levels/isle/forest/rooms.js';
import { layForestGrid } from './forest-grid.mjs';
import { LAB_BOTS, newMemory } from '../src/lab/bots.js';

// The wood's bark in the eye's grid, as live (else the eye here walks a wood the player never sees).
layForestGrid();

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
/** The picture's way along the ground (its real direction, from the camera itself), radians as yaw counts. */
const view = r => { const d = r.camera.getWorldDirection(new THREE.Vector3()); return Math.atan2(d.x, d.z); };
const turn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
/** The most the picture's direction (the camera's own) turned in one tick over `dirs`. */
const most = dirs => Math.max(0, ...dirs.slice(1).map((v, i) => v && dirs[i] ? v.angleTo(dirs[i]) : 0));
const dir = r => r.camera.getWorldDirection(new THREE.Vector3());
/** Whether his chest stands in the middle 80 % of the picture (the turn limit must never lose him from it). */
const framed = (r, h) => { r.camera.updateMatrixWorld(); const p = new THREE.Vector3(h.x, h.y + 1, h.z).project(r.camera); return Math.abs(p.x) < .8 && Math.abs(p.y) < .8 && p.z < 1; };

test('pressed against a giant the forest eye turns aside to a free line and keeps its side: no rocking', () => {
  const run = forestRun(), r = rig(run);
  againstGiant(run);
  r.reset(run.hero);
  const yaws = [], views = [];
  let lost = 0;
  for (let i = 0; i < 180; i++) { tick(run, r); yaws.push(r.yaw); views.push(dir(r)); if (i >= 30 && !framed(r, run.hero)) lost++; }
  assert.equal(lost, 0, `he left the middle of the picture in ${lost} ticks`);
  assert.ok(most(views.slice(30)) < 4 * Math.PI / 180, `the picture turned ${(most(views.slice(30)) * 180 / Math.PI).toFixed(1)}° in one tick`);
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

test('stepping to and fro at a giant for 5 s: he stays framed, the picture never jumps, its side changes at most once', () => {
  const run = forestRun(), r = rig(run);
  const { a } = againstGiant(run);
  r.reset(run.hero);
  const views = [], sides = [];
  let lost = 0;
  for (let i = 0; i < 300; i++) {
    const out = Math.floor(i / 30) % 2 ? 1 : -1;
    tick(run, r, { x: Math.cos(a) * out, z: Math.sin(a) * out });
    if (i >= 30 && !framed(r, run.hero)) lost++;
    views.push(dir(r)); sides.push(Math.abs(r.seen.aside) > .05 ? Math.sign(r.seen.aside) : 0);
  }
  assert.ok(most(views.slice(30)) < 4 * Math.PI / 180, `the picture turned ${(most(views.slice(30)) * 180 / Math.PI).toFixed(1)}° in one tick`);
  assert.equal(lost, 0, `he left the middle of the picture in ${lost} ticks`);
  let changes = 0;
  let held = 0;
  for (const side of sides) if (side) { if (held && side !== held) changes++; held = side; }
  assert.ok(changes <= 1, `the eye's side changed ${changes} times`);
});

test('a new press of forward beside a giant walks him into the picture, within 20° of its middle', () => {
  const run = forestRun(), r = rig(run);
  againstGiant(run);
  r.reset(run.hero);
  for (let i = 0; i < 120; i++) tick(run, r);
  // as src/main.js takes a new key: its way from the rig's heading
  const h = r.heading, from = [run.hero.x, run.hero.z];
  for (let i = 0; i < 30; i++) tick(run, r, { x: Math.sin(h), z: Math.cos(h) });
  const went = Math.atan2(run.hero.x - from[0], run.hero.z - from[1]);
  assert.ok(Math.abs(turn(went, view(r))) < 20 * Math.PI / 180, `forward went ${(turn(went, view(r)) * 180 / Math.PI).toFixed(1)}° off the picture's middle`);
});

// The places of isle-forest's wander (seed 7 on b2cc2c8a) where the picture turned 6-33° in a tick by itself: the eye
// jumped in as the room behind him shut. Walked there in eight ways, the picture turns under 4° every tick after the
// settle, and he stays framed.
// (and the four where the eye stood straight over him, pressed to the Elder's foot or in the thicket: up to 101°)
for (const [x, z, y] of [[-169.95, -176.9], [-156.3, -198.8], [-155.2, -190.9], [-137.9, -183.0], [-126.3, -203.3], [-125.2, -210.05, 30],
  [-156.84, -268.4], [-161.22, -281.88], [-171.36, -181.21], [-146.68, -267.97]]) {
  test(`walking about (${x}, ${z}) the picture never jumps in`, () => {
    const run = forestRun(), r = rig(run), at = floor(run, x, z, (y ?? 16) + .5).y;
    Object.assign(run.hero, { x, z, y: at, px: x, pz: z, py: at, vx: 0, vz: 0, vy: 0, air: 0, top: at, state: 'move', stateTick: 0 });
    r.reset(run.hero);
    const dirs = [];
    let lost = 0, settle = 0;
    for (let i = 0; i < 30; i++) tick(run, r);
    let settled = r.seen.saves;
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * 2 * Math.PI;
      for (let i = 0; i < 40; i++) {
        const was = [run.hero.x, run.hero.z];
        tick(run, r, { x: Math.sin(a), z: Math.cos(a) });
        // where the rules put him elsewhere (a fall, the way back in) the eye may cut: a new strip begins after the settle
        if (Math.hypot(run.hero.x - was[0], run.hero.z - was[1]) > 2) { settle = 30; dirs.push(null); r.reset(run.hero); }
        if (settle > 0) { settle--; settled = r.seen.saves; continue; }
        dirs.push(dir(r)); if (!framed(r, run.hero)) lost++;
      }
    }
    assert.ok(most(dirs) < 4 * Math.PI / 180, `the picture turned ${(most(dirs) * 180 / Math.PI).toFixed(1)}° in one tick`);
    assert.equal(r.seen.saves - settled, 0, `the frame rule had to turn the picture past its limit (${r.seen.saves} saves, ${settled} by settles)`);
    assert.equal(lost, 0, `he left the middle of the picture in ${lost} ticks`);
  });
}

// The wanderer's way at the Elder's foot (isle-forest, seeds 7 and 11: up to 92° a tick): pressed toward his middle,
// a few steps, the hand turning the eye now and then. Outside the hand's own ticks the picture turns under 4°.
for (const [x, z] of [[-161.22, -281.88], [-156.84, -268.4], [-161.76, -282.23], [-157.03, -271.12], [-156.98, -271.02], [-146.67, -267.99], [-139.4, -241.34]]) {
  test(`pressed to the Elder's foot at (${x}, ${z}) with the hand turning, the picture never swings`, () => {
    const run = forestRun(), r = rig(run), at = floor(run, x, z, 16.5).y;
    const dx = -170 - x, dz = -272 - z, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d;
    Object.assign(run.hero, { x, z, y: at, px: x, pz: z, py: at, fx: ux, fz: uz, vx: 0, vz: 0, vy: 0, air: 0, top: at, state: 'move', stateTick: 0 });
    r.reset(run.hero);
    for (let i = 0; i < 30; i++) tick(run, r);
    const turns = [.9, -1.3, .5, -.6, 1.6, -.4];
    let worst = 0, prev = dir(r), lastTurns = r.turns;
    for (let i = 0; i < 720; i++) {
      if (i % 75 === 0) r.turn(turns[(i / 75) % turns.length], 0);
      const step = Math.floor(i / 40) % 3;
      tick(run, r, step === 0 ? { x: ux, z: uz } : step === 1 ? { x: -uz * .7, z: ux * .7 } : {});
      const now = dir(r);
      if (r.turns === lastTurns && !(r.seen.hand > 1.95)) worst = Math.max(worst, now.angleTo(prev));
      lastTurns = r.turns;
      prev = now;
    }
    assert.ok(worst < 4 * Math.PI / 180, `the picture turned ${(worst * 180 / Math.PI).toFixed(1)}° in one tick by itself`);
  });
}

// The lab's wanderer as isle-forest's wander runs it (7: 16 ticks over 4°, up to 73°, most at the Elder's east foot):
// the hand turns the eye every 2.5 s. The tick after a hand turn was the worst: the eye then caught up a tick late.
for (const [x, z] of [[-150, -268], [-138, -236]]) {
  test(`the wanderer from (${x}, ${z}) for 4000 ticks with the hand turning: the picture never jumps by itself`, () => {
    const run = forestRun(), at = floor(run, x, z, 16.5).y;
    Object.assign(run.hero, { x, z, y: at, px: x, pz: z, py: at, vx: 0, vz: 0, vy: 0, air: 0, top: at, state: 'move', stateTick: 0 });
    const r = rig(run), mem = newMemory(7), turns = [.9, -1.3, .5, -.6, 1.6, -.4];
    let prev = null, lastTurns = r.turns, worst = 0, at1 = null;
    for (let t = 0, k = 0; t < 4000; t++) {
      if (t % 150 === 0) r.turn(turns[++k % turns.length], 0);
      const was = [run.hero.x, run.hero.z];
      tick(run, r, LAB_BOTS.wanderer(run, mem));
      const now = dir(r);
      // the rules put him elsewhere (the way back in): the game cuts the picture there
      if (Math.hypot(run.hero.x - was[0], run.hero.z - was[1]) > 2) { r.reset(run.hero); prev = null; }
      if (prev && r.turns === lastTurns && run.part === 'forest') {
        const a = now.angleTo(prev);
        if (a > worst) { worst = a; at1 = [t, run.hero.x.toFixed(1), run.hero.z.toFixed(1)]; }
      }
      lastTurns = r.turns;
      prev = dir(r);
    }
    assert.ok(worst < 4 * Math.PI / 180, `the picture turned ${(worst * 180 / Math.PI).toFixed(1)}° in one tick (tick ${at1})`);
  });
}
