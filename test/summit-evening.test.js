import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BoxGeometry, Group, Matrix4, Mesh, PerspectiveCamera, ShaderLib, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { faces } from '../src/view/face.js';
import { shared } from '../src/view/light.js';
import { LEVELS } from '../src/levels/index.js';
import { floor as ground } from '../src/levels/ground.js';
import { createCamera } from '../src/camera.js';
import { createRun, step, readCheckpoint } from '../src/sim.js';
import { keepIsle } from '../src/story.js';
import { FIGHTS } from '../src/lab/fights.js';
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { meadowView } from '../src/view/stages/isle/meadow/index.js';
import { seats } from '../src/levels/summit/index.js';
import { chairs, dinnerCamera } from '../src/view/stages/summit/chairs.js';
import { creditAt, crownView, cues } from '../src/view/stages/summit/closing.js';
import { hearthShot } from '../src/view/stages/summit/hearth-shot.js';

const names = seats.map(s => s.name);
const sets = Array.from({ length: 2 ** names.length }, (_, bits) =>
  Object.fromEntries(names.map((name, i) => [name, bits & (1 << i) ? 'helped' : 'awake'])));

for (const friends of sets) {
  const guests = names.filter(k => friends[k] === 'helped');
  test('evening seats: ' + (guests.join('+') || 'alone'), () => {
    const places = chairs(seats, friends);
    const ids = places.map(p => p[0]);
    assert.deepEqual(ids.slice().sort(), ['keeper', 'hero', ...guests].sort());
    const eachPair = fn => places.forEach((p, i) => places.slice(i + 1).forEach(q => fn(p, q)));
    eachPair(([a, x, z, bx, bz], [b, u, v, bu, bv]) => {
      assert.ok(Math.hypot(x - u, z - v) >= 1.14, a + '/' + b + ' bodies');
      assert.ok(Math.hypot(bx - bu, bz - bv) > .6, a + '/' + b + ' bowls');
    });
    if (guests.includes('pip') && guests.includes('mirel')) {
      const right = places.filter(p => p[1] > 1).sort((a, b) => a[1] - b[1]);
      assert.deepEqual(right.map(p => p[0]), ['pip', 'mirel']);
      assert.ok(Math.hypot(right[1][1] - right[0][1], right[1][2] - right[0][2]) < 1.3);
    }
    for (const [width, height] of [[390, 844], [1280, 720]]) {
      const aspect = width / height;
      const { x, y, z, lens, aim, centre } = dinnerCamera(places, aspect);
      const cam = new PerspectiveCamera(lens, aspect, .01, 150);
      // The dinner shot sways around the square, even when it aims off centre.
      for (const eyeX of [x - .09, x, x + .09, -.10, -.05]) {
        cam.position.set(eyeX, y, z);
        cam.lookAt(x, aim, centre);
        cam.updateMatrixWorld();
        const project = (px, py, pz) => new Vector3(px, py, pz).project(cam);
        const centres = new Map(), lights = new Map();
        for (const [id, px, pz, bx, bz] of places) {
          centres.set(id, project(px, 1.06, pz));
          lights.set(id, project(bx, .49, bz));
          const samples = [project(px - .48, 1.44, pz), project(px + .48, 1.44, pz),
            project(bx - .14, .34, bz), project(bx + .14, .62, bz)];
          for (const p of samples) {
            assert.ok(Math.abs(p.x) < .98 && p.y > -.65 && p.y < .82 && Math.abs(p.z) < 1,
              id + ' outside ' + width + ' at ' + p.toArray());
          }
        }
        eachPair(([a], [b]) => {
          assert.ok(Math.abs(centres.get(a).x - centres.get(b).x) * width / 2 > 34, a + '/' + b + ' faces');
          assert.ok(Math.abs(lights.get(a).x - lights.get(b).x) * width / 2 > 24, a + '/' + b + ' flames');
        });
        if (centres.has('pip') && centres.has('mirel')) {
          const row = ids.slice().sort((a, b) => centres.get(a).x - centres.get(b).x);
          assert.equal(row.indexOf('mirel'), row.indexOf('pip') + 1);
        }
      }
    }
  });
}

function supper(friends = {}) {
  return { level: 'isle', part: 'hearth', tale: { phase: 'temple' }, friends,
    parts: { summit: { step: 'epilogue', story: { age: 1 } } } };
}

test('the evening opens on the restored answer and never returns to an earlier shot', () => {
  const view = cues(), run = supper(), s = run.parts.summit.story;
  for (const question of ['dawnWho', 'dawnWhoHalden']) {
    view.reset();
    view.spoken(run, question);
    assert.equal(view.frame(1).glance, 0);
    view.spoken(run, 'dawnTurns');
    assert.equal(view.frame(354).dark, true);
    assert.equal(view.frame(420).lit, false);
  }
  view.reset();
  view.spoken(run, 'dawnTurns');
  assert.equal(view.frame(1).glance, 1);
  assert.equal(view.frame(1).dark, false);
  for (const restored of ['dawnAgain', 'dawnPrettier']) {
    view.reset();
    view.spoken(run, restored);
    const first = view.frame(1);
    assert.ok(first.dark && first.lit);
    assert.equal(first.since, restored === 'dawnAgain' ? 0 : 108);
    view.spoken(run, undefined);
    s.age = 12;
    view.spoken(run, restored);
    assert.equal(view.frame(12).since, first.since + 11);
    s.age = 1;
  }
  view.reset();
  assert.equal(view.frame(1).lit, false);
});

test('the cage opens for every restored Orrin line without moving the crown clock', () => {
  const view = crownView();
  for (const name of ['orrinWarm', 'orrinDone', 'orrinLong']) {
    const run = { stepName: 'crown', story: { age: 1 } };
    view.reset();
    view.spoken('lanternBye');
    assert.equal(view.age(run), 1);
    view.spoken(name);
    view.spoken(undefined);
    assert.equal(view.age(run), 240);
    assert.equal(run.story.age, 1);
    run.story.age = 565;
    assert.equal(view.age(run), 565);
    run.stepName = 'lantern';
    assert.equal(view.age(run), 0);
  }
});

test('five in-game credits share the existing ten seconds', () => {
  const headings = ['Ruin Isle', 'Character animation', 'Typefaces', 'Recorded sounds', '3D engine'];
  for (const [i, title] of headings.entries()) {
    const start = i * 120;
    assert.equal(creditAt(start).opacity, 0);
    assert.equal(creditAt(start + 60).heading, title);
    assert.equal(creditAt(start + 60).opacity, 1);
    assert.equal(creditAt(start + 119).heading, title);
  }
});

// Stub meshes test ownership and cleanup. Character silhouettes need real frames.
async function tableFixture(files = {}) {
  const root = new Group(), home = new Group(), floor = new Mesh(new BoxGeometry());
  floor.name = 'plain-hearth';
  home.add(floor);
  root.add(home);
  for (const key of ['hero', 'keeper', 'lantern', 'granny', 'dorn', 'pip', 'mirel']) {
    if (files[key]) continue;
    const scene = new Group();
    scene.add(new Mesh(new BoxGeometry()));
    files[key] = { scene, animations: [] };
  }
  const shot = await hearthShot(root, home, files, seats, async () => {});
  return { root, home, floor, files, shot };
}

// Use the real bones and facial patches. As in cast-body, omit image decoding in Node.
async function model(name) {
  const bytes = await readFile(new URL(`../public/${name}.glb`, import.meta.url));
  const size = bytes.readUInt32LE(12), file = JSON.parse(bytes.toString('utf8', 20, 20 + size));
  delete file.images; delete file.textures; delete file.samplers;
  if (file.materials) file.materials = file.materials.map(m => ({ name: m.name }));
  const text = JSON.stringify(file), json = Buffer.from(text + ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4));
  const data = Buffer.concat([bytes.subarray(0, 20), json, bytes.subarray(20 + size)]);
  data.writeUInt32LE(data.length, 8);
  data.writeUInt32LE(json.length, 12);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '');
}

test('the seated pair share private light and a restored answer starts in the same pose', async t => {
  const files = { hero: await model('hero'), keeper: await model('keeper'), pip: await model('pip') };
  const old = faces.live, source = faces.source, player = {};
  t.after(() => { faces.source = source; faces.live = old; });
  faces.live = { tavi: player };
  faces.source = (await model('faces')).scene;
  const island = () => JSON.stringify([shared.uFire.value, shared.uWarmLights.value]);
  const before = island();
  const { root, shot } = await tableFixture(files);
  function registry() {
    assert.ok(faces.live.tavi === player && !Object.hasOwn(faces.live, 'keeper'), 'live cast changed');
    assert.equal(island(), before, 'shared lighting changed');
  }
  registry();
  const room = root.getObjectByName('Evening square');
  const boy = room.getObjectByName('tavi face'), keeper = room.getObjectByName('keeper face');
  const rig = { camera: new PerspectiveCamera(), shot: { at: new Vector3(), to: new Vector3() } };
  const own = boy.material.userData.uniforms;
  assert.ok(own.uFire.value !== shared.uFire.value && own.uWarmLights.value.every((s, i) =>
    s.atRadius !== shared.uWarmLights.value[i].atRadius && s.radiance !== shared.uWarmLights.value[i].radiance));
  const actors = [boy, keeper, room.getObjectByName('tavi brows')];
  for (const key of ['hero', 'keeper']) room.getObjectByName('At table ' + key).traverse(o => {
    if (o.isSkinnedMesh && o.name !== 'Cape') actors.push(o);
  });
  assert.equal(actors.length, 5);
  for (const actor of actors) {
    const { vertexShader, fragmentShader } = ShaderLib.lambert;
    const shader = { uniforms: {}, vertexShader, fragmentShader };
    actor.material.onBeforeCompile(shader);
    assert.ok(shader.uniforms.uFire === own.uFire && shader.uniforms.uWarmLights === own.uWarmLights, actor.name);
  }
  const run = supper({ pip: 'helped' }), story = run.parts.summit.story;
  function frame(age, cue, calm = false) {
    story.age = age;
    shot.spoken(run, cue);
    shot.frame(run, rig, calm);
    root.updateMatrixWorld(true);
    registry();
    return [rig.shot.lens, ...own.uLook.value.toArray(), ...boy.matrixWorld.elements, ...keeper.matrixWorld.elements];
  }
  const light = () => JSON.stringify([own.uFire.value, own.uWarmLights.value]);
  frame(1, 'dawnWho', true);
  const calm = light();
  const answer = frame(200, 'dawnTurns', true);
  assert.equal(light(), calm);
  assert.ok(answer[1] < 0, 'Tavi faces Halden');
  frame(270, 'dawnTurns');
  shot.reset();
  assert.deepEqual(frame(1, 'dawnTurns'), answer);
  const live = light();
  assert.notEqual(live, calm);
  assert.deepEqual(frame(1, undefined), answer);
  assert.equal(light(), live, 'light changed while held');
  shot.dispose();
  registry();
});

test('one table and one lamp survive a late island, Skip, free and a second visit', async () => {
  const { root, home, floor, files, shot } = await tableFixture();
  const rig = { camera: new PerspectiveCamera(), shot: { at: new Vector3(), to: new Vector3() } };
  const room = root.getObjectByName('Evening square'), lamp = root.getObjectByName('Summit lantern');
  assert.ok(room && lamp);
  assert.ok(room.children.some(c => c.geometry === floor.geometry));
  for (const key of ['hero', 'keeper', 'lantern']) {
    const original = files[key].scene.children[0];
    const actor = key === 'lantern' ? lamp : room.getObjectByName('At table ' + key);
    const copy = actor.children[0].children[0];
    assert.ok(copy.geometry !== original.geometry, key + ' has its own geometry');
    assert.ok(copy.material !== original.material, key + ' has its own material');
  }
  for (const friends of sets) {
    const run = supper(friends), part = run.parts.summit;
    shot.reset();
    shot.spoken(run, 'dawnTurns');
    assert.ok(shot.frame(run, rig, false));
    assert.ok(!home.visible && room.visible && lamp.visible);
    for (const key of ['hero', 'keeper', ...names]) {
      const here = key === 'hero' || key === 'keeper' || friends[key] === 'helped';
      assert.equal(room.getObjectByName('At table ' + key).visible, here);
    }
    const places = chairs(seats, friends);
    const cups = room.getObjectByName('Fire cups'), flames = room.getObjectByName('Supper flames');
    const supports = room.getObjectByName('Supper supports');
    assert.equal(cups.count, places.length);
    assert.equal(flames.count, places.length + 3);
    for (const [i, [id,,, x, z]] of places.entries()) {
      const cup = new Matrix4(), flame = new Matrix4();
      cups.getMatrixAt(i, cup);
      flames.getMatrixAt(i + 3, flame);
      for (const m of [cup, flame]) {
        assert.ok(Math.hypot(m.elements[12] - x, m.elements[14] - z) < .001, 'own fire for ' + id);
      }
      assert.ok(flame.elements[13] > cup.elements[13], 'wick above cup for ' + id);
      if (names.includes(id)) {
        const support = new Matrix4(), base = new Vector3().setFromMatrixPosition(cup);
        let matches = 0;
        for (let j = 0; j < supports.count; j++) {
          supports.getMatrixAt(j, support);
          const top = new Vector3(0, .5, 0).applyMatrix4(support);
          if (top.distanceTo(base) < .001) matches++;
        }
        assert.equal(matches, 1, 'one support beneath ' + id + ' bowl');
      }
    }
    home.add(new Group());
    shot.spoken(run, 'dawnAgain');
    shot.frame(run, rig, false);
    assert.ok(!home.visible && !room.visible && root.getObjectByName('Last light').visible);
    assert.ok(root.getObjectByName('Summit lantern') === lamp, 'same lantern across the cut');
    part.step = 'credits';
    shot.frame(run, rig, true);
    assert.ok(home.visible && !room.parent.visible && rig.shot.free);
    delete run.parts.summit;
    assert.equal(shot.frame(run, rig, false), false);
    assert.ok(home.visible && !rig.shot.free && !shot.active);
  }
  shot.dispose();
  assert.deepEqual(root.children.map(c => c.name), [home.name]);
});

for (const resume of [false, true]) for (const skip of [false, true]) {
  test(`credits cut once to the meadow fire (Continue ${resume}, Skip ${skip})`, async t => {
    const { shot } = await tableFixture();
    t.after(() => shot.dispose());
    for (const [width, height] of [[1280, 720], [390, 844]]) {
      const checkpoint = keepIsle(FIGHTS['summit-halden'].setup({ seed: 7 }));
      checkpoint.parts.summit.step = 'epilogue';
      checkpoint.parts.summit.story.n = 4;
      let run = createRun({ checkpoint });
      const rig = createCamera();
      rig.resize(width, height);
      rig.place(eyeFor(LEVELS.isle, [meadowView]), (x, z) => ground(run, x, z, run.hero.y + .6)?.y ?? null);
      rig.reset(run.hero);
      function frame() {
        const h = run.hero;
        shot.frame(run, rig, false);
        rig.update(run, h.px, h.py, h.pz, 1 / 60, false);
        rig.camera.updateMatrixWorld(true);
      }
      function framed() {
        const { x, y, z } = run.hero;
        const chest = new Vector3(x, y + 1, z);
        assert.ok(rig.camera.position.distanceTo(chest) < 16, 'follow pivot left behind at ' + width);
        const point = chest.project(rig.camera);
        assert.ok(Math.abs(point.x) < .9 && Math.abs(point.y) < .9 && Math.abs(point.z) < 1,
          'Tavi outside ' + width + ' at ' + point.toArray());
      }
      for (let i = 0; i < 720 + 120; i++) step(run);
      assert.equal(run.parts.summit.step, 'credits');
      frame();
      if (resume) {
        const saved = readCheckpoint(JSON.parse(JSON.stringify(keepIsle(run))));
        assert.ok(saved, 'real credits checkpoint');
        run = createRun({ checkpoint: saved });
        shot.reset();
        rig.reset(run.hero);
        step(run);
        assert.equal(run.parts.summit.step, 'credits');
      }
      const reset = t.mock.method(rig, 'reset');
      if (skip) {
        for (let i = 0; i < 59; i++) step(run, { power: i === 0, powerHeld: true });
        assert.equal(run.buffer.holdTicks, 59);
      } else {
        for (let i = run.parts.summit.story.age; i < 599; i++) step(run);
        assert.equal(run.parts.summit.story.age, 599);
      }
      frame();
      assert.ok(shot.active && rig.shot.free && rig.shot.on === 1);
      assert.equal(reset.mock.callCount(), 0);
      step(run, { powerHeld: skip });
      assert.equal(run.part, 'meadow');
      assert.equal(run.stepName, 'free');
      const { x, y, z, px, py, pz } = run.hero;
      const fire = LEVELS.isle.fireAt(run, 'meadow');
      assert.deepEqual([px, py, pz], [x, y, z]);
      assert.deepEqual([x, z], [fire.x, fire.z]);
      frame();
      assert.ok(!shot.active && !rig.shot.free && !rig.shot.on);
      framed();
      assert.equal(reset.mock.callCount(), 1);
      assert.ok(reset.mock.calls[0].arguments[0] === run.hero, 'follow the new body');
      rig.turn(.12, 0);
      for (let i = 0; i < 15; i++) {
        step(run, { x: Math.sin(rig.heading), z: Math.cos(rig.heading), powerHeld: skip });
        frame();
        framed();
      }
      assert.ok(Math.hypot(run.hero.x - x, run.hero.z - z) > .1);
      assert.equal(reset.mock.callCount(), 1);
    }
  });
}
