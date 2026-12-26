import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createCamera } from '../src/camera.js';
import { createRun, step } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { BRAZIERS, COURT, ground } from '../src/levels/vigil/land.js';
import { filmLong } from '../src/levels/vigil/takings.js';
import { camera, vigilShot } from '../src/view/stages/vigil/camera.js';

// After a taking's film both stand back where they stood (film-place.test.js). The play's eye takes its place there at
// once (src/camera.js settle): within 6 ticks and for the 60 after the film, wherever they stood (at the door, against
// a door post, by a bowl, at a parapet, on the square), it looks neither steeply down nor up (outside the turn to the
// dying pillar, which aims at the pillar by design), stands at least 3.5 m from the Keeper and (but for a fifth of a
// second) 2.5 m from the King, the King covers the Keeper
// at most a fifth of a second and stands in the frame or within 40 degrees of its edge (a tenth of a second excepted:
// his own leap).
let turns = 0;
const FILMS = { hammer: [], spear: ['hammer'], dawn: ['hammer', 'spear'], fire: ['hammer', 'spear', 'dawn'] };

function afterFilm(arena, kx, kz, hx, hz, name, yaw0) {
  const run = createRun({ level: 'vigil', step: 'king', seed: 7 }), king = run.enemies[0];
  Object.assign(run.story, { arena, side: arena, wakeAt: run.tick - 600, inAt: run.tick - 500 });
  Object.assign(king, { state: 'tired', stateTicks: 20000, stateTick: 0, x: kx, z: kz, px: kx, pz: kz });
  const y = ground.height(hx, hz);
  Object.assign(run.hero, { x: hx, z: hz, px: hx, pz: hz, y, py: y, vy: 0, air: 0, fx: Math.sin(yaw0), fz: Math.cos(yaw0) });
  const rig = createCamera(); rig.place(camera, ground.height); rig.resize(1280, 720); rig.reset(run.hero);
  const drive = () => { vigilShot(run, rig, run.hero, 1 / 60, false); rig.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, false); rig.camera.updateMatrixWorld(); };
  for (let i = 0; i < 90; i++) drive();
  for (const p of FILMS[name]) run.story.powers[p] = false;
  run.story.life = .01;
  LEVELS.vigil.update(run, [{ type: 'hurt', by: 'shadow' }]);
  for (let t = 0, long = filmLong(run, name); t < long; t++) { drive(); step(run, {}); }
  const faults = [], cam = rig.camera, v = new THREE.Vector3(), dir = new THREE.Vector3();
  let covered = 0, out = 0, near = 0;
  for (let t = 0; t < 60; t++) {
    drive();
    const h = run.hero, p = cam.position, ky = ground.height(king.x, king.z), pan = camera.frame(run).pan > 0;
    cam.getWorldDirection(dir);
    const down = Math.asin(-dir.y) * 180 / Math.PI, gap = Math.hypot(p.x - h.x, p.y - h.y - 1, p.z - h.z);
    v.set(king.x, ky + 3, king.z).project(cam);
    const half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) * 180 / Math.PI;
    if (v.z > 1 || (Math.abs(v.x) - 1) * half > 40) out++;
    let hidden = false;
    for (let s = .05; s < .95; s += .05) {
      const q = p.clone().lerp(new THREE.Vector3(h.x, h.y + 1.1, h.z), s);
      if (Math.hypot(q.x - king.x, q.z - king.z) < 1 && q.y > ky && q.y < ky + 4.5) hidden = true;
    }
    if (hidden) covered++;
    // The turn to the dying pillar never widens the play's lens (72 in a wide frame) and never rolls the picture.
    const roll = Math.asin(Math.abs(new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).y)) * 180 / Math.PI;
    if (cam.fov > 72.5) faults.push(`t ${t}: a ${cam.fov.toFixed(0)} degree lens`);
    if (roll > .5) faults.push(`t ${t}: the picture rolled ${roll.toFixed(1)} degrees`);
    // A turn shows what it turns to: at its height the pillar's falling head stands in the picture.
    const f = camera.frame(run);
    if (f.pan > .95 && f.turn > .95 && f.turnOk) {
      turns++;
      v.set(f.beacon.x, f.beacon.y + 2.6 + 460 * f.beaconLife ** 1.5, f.beacon.z).project(cam);
      if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) faults.push(`t ${t}: turned to a pillar head out of the picture`);
    }
    if (t < 6) continue;
    if (!pan && (down > 50 || down < -10)) faults.push(`t ${t}: looks ${down.toFixed(0)} degrees down`);
    if (gap < 3.5) faults.push(`t ${t}: the eye ${gap.toFixed(1)} m from him`);
    if (Math.hypot(p.x - king.x, p.z - king.z) < 2.5) near++;
    if (near > 12) faults.push(`t ${t}: the King's body at the lens`);
    if (covered > 12) faults.push(`t ${t}: the King covers him`);
    if (!pan && out > 6) faults.push(`t ${t}: the King out of the frame`);
    step(run, {});
  }
  return faults;
}

const PLACES = {
  court: { door: [0, -62.6], doorL: [-2, -62.6], doorR: [2, -62.6], postL: [-2.8, -62.3], postR: [2.8, -62.3], bowlL: [-9, -58.8], bowlR: [9, -58.8],
    bowlR2: [11.2, -58.6], parapetL: [-12, -56], parapetR: [12, -56], south: [0, -52.6], middle: [0, -57] },
  square: { north: [0, -12.5], east: [12.5, 0], west: [-12.5, 0], south: [0, 12.5], middle: [3, 2] }
};

test('after each taking\'s film the play\'s eye takes a good place at once, from every start place, the door and its posts included', () => {
  const faults = [];
  let seen = 0;
  for (const [arena, places] of Object.entries(PLACES)) for (const [where, [hx, hz]] of Object.entries(places)) for (let a = 0; a < 4; a++) {
    const turn = a * Math.PI / 2 + .3, kx = hx + Math.sin(turn) * 2.6, kz = hz + Math.cos(turn) * 2.6;
    if (ground.walk(kx, kz) > -.8) continue;
    if (arena === 'court' && (kz < COURT.north + .8 || BRAZIERS.some(b => Math.hypot(kx - b.x, kz - b.z) < b.r + 1))) continue;
    if (arena === 'square' && Math.hypot(kx, kz) > 13.5) continue;
    // The eye before the film: toward the door (as up the stair), or toward the King.
    for (const yaw0 of [Math.PI, Math.atan2(kx - hx, kz - hz)]) for (const name of Object.keys(FILMS)) {
      const found = afterFilm(arena, kx, kz, hx, hz, name, yaw0);
      if (found.length) faults.push(`${arena} ${where} ${name} King ${kx.toFixed(1)},${kz.toFixed(1)} eye ${(yaw0 * 180 / Math.PI).toFixed(0)}: ${found[0]} (${found.length})`);
      seen++;
    }
  }
  assert.ok(seen > 300, `only ${seen} cases`);
  assert.deepEqual(faults, []);
});

// The hammer's film cuts in on its first tick (the final review: six ticks showed both bodies jumping to the film's
// place in the play's eye).
test('the hammer film is cut to on its first tick', () => {
  const run = createRun({ level: 'vigil', step: 'king', seed: 7 }), king = run.enemies[0];
  Object.assign(run.story, { arena: 'court', side: 'court', wakeAt: run.tick - 600, inAt: run.tick - 500 });
  Object.assign(king, { state: 'tired', stateTicks: 20000, stateTick: 0, x: 6, z: -57, px: 6, pz: -57 });
  Object.assign(run.hero, { x: 6, z: -53, px: 6, pz: -53, y: ground.height(6, -53) });
  const rig = createCamera(); rig.place(camera, ground.height); rig.resize(1280, 720); rig.reset(run.hero);
  run.story.life = .01;
  LEVELS.vigil.update(run, [{ type: 'hurt', by: 'shadow' }]);
  assert.equal(run.story.taking, 'hammer');
  for (let t = 0; t < 8; t++) {
    vigilShot(run, rig, run.hero, 1 / 60, false);
    assert.equal(rig.shot.on, 1, `the film's eye at tick ${t}`);
    step(run, {});
  }
});

// The eye settles only where the rules say they put the hero (hero.warp), never because a long picture made him seem
// to jump (the final review: a 100 ms hitch in a roll turned the meadow's view 21 to 90 degrees).
test('the eye settles on the rules\' warp stamp only, not on a long jump between two pictures', () => {
  const run = createRun({ level: 'vigil', step: 'king', seed: 7 }), king = run.enemies[0];
  Object.assign(run.story, { arena: 'court', side: 'court', wakeAt: run.tick - 600, inAt: run.tick - 500 });
  Object.assign(king, { state: 'tired', stateTicks: 20000, stateTick: 0, x: .8, z: -60.1, px: .8, pz: -60.1 });
  const h = run.hero, y = ground.height(0, -62.6);
  Object.assign(h, { x: 0, z: -62.6, px: 0, pz: -62.6, y, fx: 0, fz: -1 });
  const rig = createCamera(); rig.place(camera, ground.height); rig.resize(1280, 720); rig.reset(h);
  for (let i = 0; i < 60; i++) rig.update(run, h.x, h.y, h.z, 1 / 60, false);
  const yaw = rig.yaw;
  // Two metres in one picture, no stamp: the eye keeps its yaw (the King stands before him from there, a settle
  // would turn it).
  rig.update(run, h.x + 2, h.y, h.z, 1 / 60, false);
  assert.equal(rig.yaw, yaw, 'a jump without a stamp turned the eye');
  h.warp = run.tick;
  rig.update(run, h.x + 2, h.y, h.z, 1 / 60, false);
  assert.notEqual(rig.yaw, yaw, 'the stamp did not settle the eye');
});

