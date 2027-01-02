// The forest eye's long walks, apart from test/forest-eye.test.js so node runs them beside it: the lab's wanderer at the
// Elder's foot, and the same walk at three frame rates.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCamera } from '../src/camera.js';
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { forestView } from '../src/view/stages/isle/forest/index.js';
import { createRun, step } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { LAB_BOTS, newMemory } from '../src/lab/bots.js';
import { layForestGrid } from './forest-grid.mjs';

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
function rig(run) {
  const r = createCamera();
  r.resize(1280, 720);
  r.place(eye, (x, z) => floor(run, x, z, run.hero.y + .6)?.y ?? null);
  r.reset(run.hero);
  return r;
}
const tick = (run, r, order = {}) => { step(run, order); const h = run.hero; r.update(run, h.x, h.y, h.z, 1 / 60, false); };
const dir = r => r.camera.getWorldDirection(new THREE.Vector3());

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

// The eye's path does not hang on the player's frame rate (the driver, 28 Dec): the same walk with the eye updated at
// 120, 60 and 30 pictures a second. At 120 against 60 the paths lie within 3 cm (median); at 30 the whole eye samples a
// goal that moves 18 cm between pictures, so there the forest's eye is held to the plain eye's own spread (with a margin
// for one threshold flipping a picture apart), not to centimetres.
function eyePath(x, z, per, tight = true) {
  const run = forestRun(), at = floor(run, x, z, 16.5).y, place = tight ? eye : { ...eye, swingTight: () => false };
  Object.assign(run.hero, { x, z, y: at, px: x, pz: z, py: at, vx: 0, vz: 0, vy: 0, air: 0, top: at, state: 'move', stateTick: 0, fx: 0, fz: 1 });
  const r = createCamera();
  r.resize(1280, 720);
  r.place(place, (px, pz) => floor(run, px, pz, run.hero.y + .6)?.y ?? null);
  r.reset(run.hero);
  const path = [];
  for (let t = 0; t < 600; t++) {
    const a = Math.floor(t / 60) * 1.3;
    step(run, Math.floor(t / 60) % 4 === 3 ? {} : { x: Math.sin(a), z: Math.cos(a) });
    const h = run.hero;
    if (per === .5) { if (t % 2 === 1) r.update(run, h.x, h.y, h.z, 1 / 30, false); }
    else for (let k = 0; k < per; k++) r.update(run, h.x, h.y, h.z, 1 / 60 / per, false);
    if (t % 2 === 1) path.push(r.camera.position.clone());
  }
  return path;
}
const median = (a, b) => { const d = a.map((v, i) => v.distanceTo(b[i])).sort((p, q) => p - q); return d[d.length >> 1]; };
for (const [x, z] of [[-133, -190]]) {
  test(`walking from (${x}, ${z}) the forest eye takes the same path at 30, 60 and 120 pictures a second`, () => {
    const at60 = eyePath(x, z, 1), at120 = eyePath(x, z, 2), at30 = eyePath(x, z, .5);
    const plain = median(eyePath(x, z, .5, false), eyePath(x, z, 1, false));
    assert.ok(median(at120, at60) <= .03, `at 120 the eye stood ${(median(at120, at60) * 100).toFixed(1)} cm from its path at 60 (median)`);
    assert.ok(median(at30, at60) <= plain * 1.5 + .02, `at 30 the forest eye strays ${(median(at30, at60) * 100).toFixed(1)} cm, the plain eye ${(plain * 100).toFixed(1)} cm (median)`);
  });
}

// Up the way in's steep slope (.8 m a metre) the eye's look ahead stood under the ground he climbs to, its line was
// refused at once, and the eye came down into his hood for half a second (isle-forest's hand walk, 28 Dec).
test('running up the way in, the eye never comes nearer than 2 m to his chest', () => {
  const run = forestRun(), x = -100, z = -217, at = floor(run, x, z, 30).y;
  Object.assign(run.hero, { x, z, y: at, px: x, pz: z, py: at, vx: 0, vz: 0, vy: 0, air: 0, top: at, state: 'move', stateTick: 0, fx: -1, fz: 0 });
  const r = rig(run);
  let nearest = Infinity;
  for (let t = 0; t < 150; t++) {
    tick(run, r, { x: -1, z: 0 });
    const h = run.hero;
    nearest = Math.min(nearest, r.camera.position.distanceTo(new THREE.Vector3(h.x, h.y + 1.35, h.z)));
  }
  assert.ok(nearest >= 2, `the eye came to ${nearest.toFixed(2)} m from his chest`);
});

// At the wood's mouth beside its outer wall (isle-forest's own hands, look 1100): the rules' wood rises there at the
// box's edge, and the eye's margin off a rising land refused every place beside him, so it sat in his hood. Pressed
// there 2 s in 16 ways, the eye stays 2 m off his chest at least 97 % of the time, and never under it for .7 s.
// And at the hall's south edge (look 1102): there the rooms' rim trunks, solid in the rules, refused the eye a place
// in their soft row, and walking back at it he came into its face. And in the ring of thorns: thin, drawn head-high,
// solid for him, they refused the eye behind him (the wanderer pushes into them).
for (const [name, x, z, fx, fz] of [['the outer wall at the mouth', -71.95, -219.69, -.78, -.63], ["the hall's south edge", -101.14, -226.68, -.93, -.36], ['the ring of thorns at the burning tree', -155.21, -191.57, 0, 1]]) test(`pressed against ${name}, the eye keeps out of his hood`, () => {
  let all = 0, close = 0, longest = 0;
  for (let k = 0; k < 16; k++) {
    const run = forestRun(), at = floor(run, x, z, 16).y;
    Object.assign(run.hero, { x, z, y: at, px: x, pz: z, py: at, vx: 0, vz: 0, vy: 0, air: 0, top: at, state: 'move', stateTick: 0, fx, fz });
    const r = rig(run), a = k / 16 * 2 * Math.PI;
    let stretch = 0;
    for (let t = 0; t < 156; t++) {
      tick(run, r, t < 36 ? { x: fx, z: fz } : { x: Math.cos(a), z: Math.sin(a) });
      if (t < 36) continue;
      const h = run.hero;
      all++;
      if (r.camera.position.distanceTo(new THREE.Vector3(h.x, h.y + 1.35, h.z)) < 2) { close++; longest = Math.max(longest, ++stretch); } else stretch = 0;
    }
  }
  assert.ok(close / all <= .03, `the eye was in his hood ${(close / all * 100).toFixed(1)} % of the time`);
  assert.ok(longest < 42, `for ${(longest / 60).toFixed(2)} s at once`);
});
