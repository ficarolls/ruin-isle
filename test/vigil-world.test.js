// The vigil's world: the picture's sizes agree with the land, the bridge falls and a fall comes back to stone, bots
// walk the way, the models stay light, and the picture shows the state of any run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { createRun, step } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { BRIDGE, CLOUDS, COURT, DOOR, GUARDIAN, PAIRS, PILLARS, SQUARE, STAIR, STATUES, awake, ground } from '../src/levels/vigil/land.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { TUNING } from '../src/tuning.js';
import { files as vigilFiles, hero as vigilHero, pictures as vigilPictures } from '../src/view/stages/vigil/index.js';
import { LANTERN, bridgeLayout, makeBridge } from '../src/view/stages/vigil/bridge.js';
import { easePillars, layStatues } from '../src/view/stages/vigil/state.js';
import { makeStorm } from '../src/view/stages/vigil/storm.js';
import { toon } from '../src/view/light.js';

const python = readFileSync(new URL('../tools/vigil.py', import.meta.url), 'utf8');
const constant = name => {
  const line = python.split('\n').find(l => l.startsWith(name + ' ') || l.split('=')[0].split(',').map(s => s.trim()).includes(name));
  assert.ok(line, `tools/vigil.py has ${name}`);
  const [names, values] = line.split('#')[0].split('=');
  const list = names.split(',').map(s => s.trim()), value = values.split(',').map(s => s.trim())[list.indexOf(name)];
  const read = text => Function(`return ${text.trim().replace(/math\.pi/g, 'Math.PI').replace(/\(/g, '[').replace(/\)/g, ']')}`)();
  return value.startsWith('[') || value.startsWith('(') ? read(values) : read(value);
};

test('the picture and the land agree: floors, edges, stair, court, threshold, guardians and beacons', () => {
  assert.equal(constant('SQUARE_R'), SQUARE.r);
  assert.equal(constant('BRIDGE_HALF'), BRIDGE.half);
  assert.equal(constant('BRIDGE_SOUTH'), BRIDGE.south);
  assert.equal(constant('STAIR_HALF'), STAIR.half);
  assert.equal(constant('STAIR_FROM'), STAIR.from);
  assert.equal(constant('STAIR_TO'), STAIR.to);
  assert.equal(constant('RISE'), STAIR.rise);
  assert.equal(constant('COURT_HALF'), COURT.half);
  assert.equal(constant('COURT_SOUTH'), COURT.south);
  assert.equal(constant('COURT_NORTH'), COURT.north);
  assert.equal(constant('DOOR_W'), DOOR.width);
  assert.equal(constant('DOOR_H'), DOOR.tall);
  assert.deepEqual(constant('BRIDGE_PAIRS'), PAIRS.z);
  assert.equal(constant('PAIR_X'), PAIRS.x);
  assert.deepEqual(constant('PILLARS'), PILLARS.map(p => [p.x, p.z]));
  assert.equal(constant('PILLAR_Y'), PILLARS[0].y);
  assert.equal(constant('CLOUDS'), CLOUDS);
  // The guardians round the square and the one that wakes stand where the stone was built for them.
  const ring = constant('SQUARE_STATUES').map(a => [Math.sin(a) * (SQUARE.r + 6.2), -Math.cos(a) * (SQUARE.r + 6.2)]);
  for (const [x, z] of ring) assert.ok(STATUES.some(s => Math.hypot(s.x - x, s.z - z) < 1e-6), `a guardian at ${x}, ${z}`);
  assert.ok(Math.abs(Math.hypot(GUARDIAN.x, GUARDIAN.z) - (SQUARE.r + 2.4)) < 1e-9 && Math.abs(Math.atan2(GUARDIAN.x, -GUARDIAN.z) - constant('GUARDIAN')) < 1e-9);
  // The floors are where the land says, and the court is the stair's top; the door is in the court's north side.
  assert.equal(ground.height(0, 0), 0);
  assert.equal(ground.height(0, 40), 0);
  assert.equal(ground.height(0, (COURT.south + COURT.north) / 2), COURT.y);
  assert.ok(ground.walk(DOOR.x, DOOR.z + .5) < 0 && ground.walk(DOOR.x, DOOR.z - .5) > 0, 'the threshold ends at the door');
  // From the square up the stair into the court and on to the door, nothing stops a hero walking straight.
  for (let z = 0; z > DOOR.z + .5; z -= .1) for (const x of [-STAIR.half + .5, 0, STAIR.half - .5]) assert.ok(ground.walk(x, z) < -.35, `the way is open at ${x}, ${z.toFixed(1)}`);
  for (let z = STAIR.from; z > STAIR.to; z -= .5) assert.ok(ground.height(0, z - .5) >= ground.height(0, z), 'the stair only climbs');
  // The edges are walls: nothing walkable stands beyond the parapets.
  assert.ok(ground.walk(BRIDGE.half + .6, 40) > 0 && ground.walk(0, BRIDGE.south + .6) > 0);
  assert.ok(ground.walk(SQUARE.r + .6, 0) > 0);
  // Every guardian kneels on its own stone outside the parapets; only the one that wakes puts a knee over it.
  for (const s of STATUES) assert.ok(ground.walk(s.x, s.z) > 3, `a guardian at ${s.x}, ${s.z} kneels beyond the parapet`);
  assert.ok(ground.walk(GUARDIAN.x, GUARDIAN.z) > 0 && ground.walk(GUARDIAN.knee.x, GUARDIAN.knee.z) < GUARDIAN.knee.r - .6, 'its cloak stands over the square');
  // The solid is the cloak's front and no more: from the statue's middle it reaches no farther than its stone (2.8 m at size 1).
  assert.ok(Math.hypot(GUARDIAN.knee.x - GUARDIAN.x, GUARDIAN.knee.z - GUARDIAN.z) + GUARDIAN.knee.r <= 2.85 * GUARDIAN.size);
});

test('the bridge falls metre by metre in the step colossus, as the rules and the picture both count it', () => {
  const run = createRun({ level: 'vigil', step: 'colossus', seed: 1 });
  const { hole } = LEVELS.vigil, near = BRIDGE.foot + BRIDGE.stub + .5, far = BRIDGE.south - 1;
  assert.equal(hole(0, near, run), false, 'nothing falls before the guardian is up');
  const bridge = makeBridge(() => new THREE.BoxGeometry(1, 1, 1).setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(24 * 4).fill(1), 4)), opts => toon(opts), { uniforms: {} });
  const { uFall, uMetre } = bridge.mesh.material.userData.uniforms;
  let firstGone = null, lastGone = null;
  for (let i = 0; i < 600 && run.stepName === 'colossus'; i++) {
    step(run, { x: 0, z: 0 });
    if (firstGone === null && hole(0, near, run)) {
      firstGone = run.tick;
      bridge.update(run, 0);
      assert.equal(uFall.value + Math.floor(near - BRIDGE.foot - BRIDGE.stub) * uMetre.value, firstGone, 'the picture drops the metre on the tick the rules do');
    }
    if (lastGone === null && hole(0, far, run)) lastGone = run.tick;
  }
  assert.ok(firstGone !== null && lastGone > firstGone, 'the near metres go first, the far ones later, all within the step');
  // Each lantern gives light exactly while its own metre stands, through the whole step.
  const again = createRun({ level: 'vigil', step: 'colossus', seed: 1 }), lanterns = [];
  for (let z = LANTERN.first; z < BRIDGE.south; z += LANTERN.every) lanterns.push(z);
  for (let i = 0; i < 200 && again.stepName === 'colossus'; i++) {
    step(again, { x: 0, z: 0 });
    const [from, to] = bridge.gone(again);
    for (const z of lanterns) assert.equal(z >= from && z < to, hole(0, z, again), `tick ${again.tick}: the lantern at z ${z}`);
  }
  assert.equal(hole(0, BRIDGE.foot + 1, run), false, 'the stub stays');
  // Every stone of the bridge belongs to a metre, and the stub's to none.
  for (const [, , , z, , metre] of bridgeLayout()) assert.equal(metre, z - BRIDGE.foot < BRIDGE.stub ? -1 : Math.floor(z - BRIDGE.foot - BRIDGE.stub));
});

test('a fall comes back to standing stone, before the bridge falls and after', () => {
  for (const name of ['horde', 'colossus', 'king']) {
    const run = createRun({ level: 'vigil', step: name, seed: 2 });
    run.enemies = [];
    // The last stone he stood on is out on the bridge: after the fall it is gone too.
    Object.assign(run.hero, { x: 0, z: 50, px: 0, pz: 50, safe: { x: 0, z: 50, y: 0 } });
    const backs = [];
    for (let i = 0; i < 900; i++) {
      for (const e of step(run, { x: 0, z: 0 })) if (e.type === 'back') backs.push({ ...e, tick: run.tick });
    }
    const { hero } = run;
    assert.equal(LEVELS.vigil.hole(hero.x, hero.z, run), false, `${name}: he ends on stone`);
    assert.ok(backs.length <= 1, `${name}: he falls at most once, never again and again`);
    assert.equal(backs.length, awake(run) ? 1 : 0, `${name}: he falls only where the bridge is gone`);
  }
});

test('the walker crosses the bridge to the square before the bridge\'s time runs out', () => {
  for (const seed of [1, 2, 3]) {
    const run = createRun({ level: 'vigil', step: 'bridge', seed }), memory = newMemory(seed);
    let ticks = 0;
    while (run.stepName === 'bridge' && ticks++ < 2400) step(run, BOTS.walker(run, memory));
    assert.equal(run.stepName, 'horde', `seed ${seed}: on the square`);
    assert.ok(ticks < run.tuning.vigil.bridge, `seed ${seed}: walked there in ${ticks} ticks`);
  }
});

test('the vigil\'s models stay light: bytes and triangles', () => {
  const glb = name => {
    const data = readFileSync(new URL(`../public/${name}.glb`, import.meta.url));
    const json = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString());
    let triangles = 0;
    for (const mesh of json.meshes) for (const p of mesh.primitives) triangles += json.accessors[p.indices].count / 3;
    return { bytes: statSync(new URL(`../public/${name}.glb`, import.meta.url)).size, triangles, json };
  };
  const place = glb('vigil'), statue = glb('guardian'), body = glb('guardian-body');
  assert.ok(!statue.json.images?.length && !statue.json.textures?.length, 'guardian maps ship apart');
  assert.ok(place.bytes < 3.2e6, `vigil.glb is ${place.bytes} bytes`);
  assert.ok(statue.bytes < 1.7e6, `guardian.glb is ${statue.bytes} bytes`);
  assert.ok(place.triangles < 130000, `vigil.glb has ${place.triangles} triangles`);
  // The guardian: a near and a far still copy and where its bowl sits in guardian.glb (the first picture); the rigged
  // body with its kneel and every clip in guardian-body.glb, which comes behind the first picture.
  const names = statue.json.nodes.map(n => n.name), bodyNames = body.json.nodes.map(n => n.name);
  for (const name of ['statue_near', 'statue_far', 'bowl']) assert.ok(names.includes(name), `guardian.glb has ${name}`);
  assert.ok(!names.includes('guardian_rig') && !statue.json.animations, 'the moving guardian is not in the first picture');
  assert.ok(body.json.skins?.length >= 1 && body.json.animations?.some(a => a.name === 'Kneel'));
  for (const name of ['guardian_body', 'guardian_rig']) assert.ok(bodyNames.includes(name), `guardian-body.glb has ${name}`);
  // The still copies (near, phone and far: one of near and phone is drawn) and the one skinned statue: 26 000
  // triangles drawn (the accepted test film's body; the plates had 16 600), and 13 700 more that are only drawn after a
  // great break (the stone under it) or as its falling pieces.
  assert.ok(statue.triangles + body.triangles < 66000, `the guardian has ${statue.triangles + body.triangles} triangles`);
  // What the prologue loads besides the hero and the kit: within the 6.5 MB of every model it fetches.
  const files = [...[vigilHero, 'kit', ...vigilFiles].map(name => `${name}.glb`), ...vigilPictures];
  const total = files.reduce((sum, name) => sum + statSync(new URL(`../public/${name}`, import.meta.url)).size, 0);
  assert.ok(total < 6.5e6, `the vigil fetches ${total} bytes of models`);
});

test('the pillars follow the run: a power taken puts its pillar out within a second and a half', () => {
  const run = createRun({ level: 'vigil', step: 'king', seed: 1 }), shown = [1, 1, 1, 1];
  run.story.pillars = [0, 1, 1, 1];
  for (let t = 0; t < 1.5; t += 1 / 60) easePillars(shown, run, 1 / 60);
  assert.deepEqual(shown, [0, 1, 1, 1]);
  // A run shown at the fall has them all out from its first picture: reset takes the state as it is.
  const fall = createRun({ level: 'vigil', step: 'fall', seed: 1 });
  assert.deepEqual(easePillars([...fall.story.pillars], fall, 0), [0, 0, 0, 0]);
});

test('a direct start at every step shows the right world: the guardian, its knee and the bridge', () => {
  const statues = [...STATUES, GUARDIAN], guardian = statues.length - 1;
  for (const name of LEVELS.vigil.steps) {
    const run = createRun({ level: 'vigil', step: name, seed: 9 }), up = awake(run);
    const { near, far } = layStatues(statues, run.hero, up, guardian);
    assert.equal(near.includes(guardian) || far.includes(guardian), !up, `${name}: the kneeling copy ${up ? 'is gone' : 'kneels'}`);
    assert.equal(near.length + far.length, statues.length - (up ? 1 : 0));
    assert.equal(run.solids.some(s => s.id === 'guardian'), !up, `${name}: its knee ${up ? 'is no stone' : 'is stone'}`);
    assert.equal(LEVELS.vigil.hole(0, BRIDGE.south - 2, run), name === 'king' || name === 'fall', `${name}: the far bridge`);
  }
});

test('the woken guardian leaves no copy and no stone behind, also in a run that walked there', () => {
  const run = createRun({ level: 'vigil', step: 'horde', seed: 4 });
  assert.ok(run.solids.some(s => s.id === 'guardian'));
  Object.assign(run.story, { wave: run.tuning.vigil.waves.length, waveAt: run.tick });
  run.enemies = [];
  for (let i = 0; i < 4 && run.stepName === 'horde'; i++) step(run, { x: 0, z: 0 });
  assert.equal(run.stepName, 'colossus');
  assert.equal(run.solids.some(s => s.id === 'guardian'), false);
  const restored = JSON.parse(JSON.stringify(run));
  assert.equal(awake(restored), true);
});

test('with less motion the storm flashes softly and draws no bolt', () => {
  const cues = [], storm = makeStorm(e => cues.push(e), [0, .3, -1]);
  const camera = new THREE.PerspectiveCamera();
  let brightest = 0;
  for (let i = 0; i < 60 * 30; i++) {
    storm.update({ real: 1 / 60 }, true, camera);
    brightest = Math.max(brightest, (storm.group.children[0].visible ? 9 : 0));
  }
  assert.ok(cues.length > 2, 'the storm still flashes');
  assert.equal(brightest, 0, 'no bolt is drawn');
  storm.dispose();
});

test('the braziers stand in the court corners, where nobody can go behind them', async () => {
  const { BRAZIERS } = await import('../src/levels/vigil/land.js');
  assert.equal(constant('BRAZIER_X'), BRAZIERS[1].x);
  assert.equal(constant('BRAZIER_Z'), BRAZIERS[1].z);
  for (const b of BRAZIERS) {
    assert.ok(COURT.half - Math.abs(b.x) - b.r < 2 * TUNING.hero.radius, 'a gap to the parapet');
    assert.ok(b.z - b.r - COURT.north < 2 * TUNING.hero.radius, 'a gap to the temple');
  }
});
