import assert from 'node:assert/strict';
import test from 'node:test';
import { createCamera } from '../src/camera.js';
import { createRun, step } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { BRAZIERS, COURT, SQUARE, ground } from '../src/levels/vigil/land.js';
import { FILM_PLACE, TAKINGS, filmLong, shotAt } from '../src/levels/vigil/takings.js';
import { camera, vigilShot } from '../src/view/stages/vigil/camera.js';

// The takings' films are shot in their arena's one place (FILM_PLACE), wherever the pair stood when the fire was
// taken: by a bowl, at the wall, near or far. Seen from every start place on a grid, every shot is the same, the faces
// the shot is about turn to the eye (within 80 degrees), nothing comes within .8 m of the lens, no bowl stands between
// the eye and a head; at the film's end both stand where they stood (after the flame's, the Keeper at a stance spot).
const FILMS = { hammer: [], spear: ['hammer'], dawn: ['hammer', 'spear'], fire: ['hammer', 'spear', 'dawn'] };

function film(arena, kx, kz, hx, hz, name) {
  const run = createRun({ level: 'vigil', step: 'king', seed: 7 }), king = run.enemies[0];
  Object.assign(run.story, { arena, side: arena, wakeAt: run.tick - 600, inAt: run.tick - 500 });
  Object.assign(king, { state: 'tired', stateTicks: 20000, stateTick: 0, x: kx, z: kz, px: kx, pz: kz });
  const y = ground.height(hx, hz);
  Object.assign(run.hero, { x: hx, z: hz, px: hx, pz: hz, y, py: y, vy: 0, air: 0 });
  for (const p of FILMS[name]) run.story.powers[p] = false;
  run.story.life = .01;
  LEVELS.vigil.update(run, [{ type: 'hurt', by: 'shadow' }]);
  assert.equal(run.story.taking, name);
  const rig = createCamera(); rig.place(camera, ground.height); rig.resize(1280, 720); rig.reset(run.hero);
  const B = TAKINGS[name], long = filmLong(run, name), shots = [], faults = [];
  for (let t = 0; t < long - 1; t++) {
    vigilShot(run, rig, run.hero, 1 / 60, false);
    const { at: eye, on } = rig.shot, h = run.hero, cut = shotAt(B, t);
    if (on > .5 && t % 3 === 0) {
      const ky = ground.height(king.x, king.z), heads = [[king.x, ky + 4.4, king.z], [h.x, h.y + 1.6, h.z]];
      const dx = h.x - king.x, dz = h.z - king.z, d = Math.hypot(dx, dz);
      const turn = ([x, , z], fx, fz) => Math.acos(((eye.x - x) * fx + (eye.z - z) * fz) / Math.hypot(eye.x - x, eye.z - z)) * 180 / Math.PI;
      const kingFace = cut === 4 || (cut === 1 || cut === 3) && !(name === 'dawn' && cut === 1 && t >= B.wide);
      const keeperFace = cut === 2 && name !== 'fire';
      const where = `${name} t ${t} cut ${cut}`;
      if (kingFace && turn(heads[0], dx / d, dz / d) > 80) faults.push(`${where}: the King's face ${turn(heads[0], dx / d, dz / d).toFixed(0)} deg from the eye`);
      if (keeperFace && turn(heads[1], -dx / d, -dz / d) > 80) faults.push(`${where}: the Keeper's face turned away`);
      if (Math.hypot(eye.x - king.x, eye.z - king.z) - .9 < .8 || Math.hypot(eye.x - h.x, eye.z - h.z) - .4 < .8) faults.push(`${where}: a body within .8 m of the eye`);
      for (const [x, y, z] of heads) for (let k = .05; k < .95; k += .05) {
        const px = eye.x + (x - eye.x) * k, py = eye.y + (y - eye.y) * k, pz = eye.z + (z - eye.z) * k;
        if (py < COURT.y + 3 && BRAZIERS.some(b => Math.hypot(px - b.x, pz - b.z) < b.r)) { faults.push(`${where}: a bowl between the eye and a head`); break; }
      }
      shots.push([t, eye.x, eye.y, eye.z].map(v => Math.round(v * 100) / 100).join(' '));
    }
    step(run, {});
  }
  return { run, king, shots, faults };
}

// Start places: the King here and there in his arena, the Keeper near (a hammer caught in the air beside him) or far,
// on each side of him; only places with whole stone under both.
const kings = { court: [[-9, -60], [9, -60], [0, -56.5], [-6, -54]], square: [[6, 0], [-6, 0], [0, 7], [0, -9]] };
const inside = (arena, x, z) => ground.walk(x, z) <= -.8 && (arena === 'court' ? z <= COURT.south - 1.2 && z >= COURT.north + 1 && Math.abs(x) <= COURT.half - 1
  && BRAZIERS.every(b => Math.hypot(x - b.x, z - b.z) > b.r + .8) : Math.hypot(x - SQUARE.x, z - SQUARE.z) <= SQUARE.r - 1.5);

test('every taking\'s film is the same film from any start place on the court and the square, faces to the eye, no bowl or body before it, and both stand back where they stood', () => {
  for (const arena of ['court', 'square']) for (const name of Object.keys(FILMS)) {
    let first = null, seen = 0;
    for (const [kx, kz] of kings[arena]) for (const gap of [1.6, 5]) for (let a = 0; a < 4; a++) {
      const hx = kx + Math.sin(a * Math.PI / 2 + .4) * gap, hz = kz + Math.cos(a * Math.PI / 2 + .4) * gap;
      if (!inside(arena, kx, kz) || !inside(arena, hx, hz)) continue;
      const { run, king, shots, faults } = film(arena, kx, kz, hx, hz, name), place = FILM_PLACE[arena];
      const from = `${arena} King ${kx},${kz} Keeper ${hx.toFixed(1)},${hz.toFixed(1)}`;
      assert.deepEqual(faults, [], from);
      assert.ok(shots.length > 20, `${from} ${name}: the film is not on screen`);
      // Near and far differ in the hammer's first shot (he leaps at the King, or hurls it); the rest is one film.
      const key = gap > 2 || name !== 'hammer' ? 'far' : 'near';
      first ??= {};
      if (first[key]) assert.deepEqual(shots, first[key], `${from} ${name}: another film than from the first place`);
      else first[key] = shots;
      assert.notDeepEqual([king.x, king.z], [place.x, place.z], `${from} ${name}: the King was not given back his place`);
      assert.deepEqual([king.x, king.z], [kx, kz], `${from} ${name}: the King's place`);
      if (name !== 'fire') assert.deepEqual([run.hero.x, run.hero.z], [hx, hz], `${from} ${name}: the Keeper's place`);
      seen++;
    }
    assert.ok(seen >= 12, `${arena} ${name}: only ${seen} start places`);
  }
});
