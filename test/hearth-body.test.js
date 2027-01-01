// The streamed Hearth's named meshes, shared atlas, and walked surfaces.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { AnimationClip, Box3, Group, Matrix4, Mesh, MeshLambertMaterial, NumberKeyframeTrack, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { heightAt, world } from '../src/board.js';
import { FIRE_LIGHT, PLANK_BOARDS, SHELLS, TOWER_SHELL, out } from '../src/levels/isle/hearth/shell.js';
import { FIGURES, HOUSES, PAVING, SEATS, SQUARE, TREE, WAKE } from '../src/levels/isle/hearth/village.js';
import { MAP_QUARTERS, doorBlocks, staticBlocks } from '../src/view/stages/isle/hearth/blocks.js';
import { hearthView } from '../src/view/stages/isle/hearth/index.js';
import { CROWNS, makeBodyLand } from '../src/view/stages/isle/hearth/land.js';
import { makePeople } from '../src/view/stages/isle/hearth/people.js';
import { makePillars } from '../src/view/stages/isle/pillars.js';
import { groundPoints } from '../tools/ground-points.mjs';
import { toon } from '../src/view/light.js';

test('turning on the gorge rim culls only the draw, preserving the filtered instance lists and shadows', () => {
  const { group, update } = makeBodyLand(() => new MeshLambertMaterial(), {});
  const camera = new PerspectiveCamera(60, 430 / 932, .1, 1000);
  const at = camera.position.set(0, 7, -140);
  update(at, at);
  const draw = (mesh, target) => {
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const count = mesh.count;
    mesh.onBeforeRender(null, null, camera);
    const drawn = mesh.count;
    mesh.onAfterRender();
    mesh.onBeforeShadow();
    assert.equal(mesh.count, count);
    return drawn;
  };
  for (const name of ['body-grass', 'body-trees', 'body-far-trees', 'body-rocks']) {
    const mesh = group.getObjectByName(name), matrix = new Matrix4();
    const { count, castShadow } = mesh, { version, array } = mesh.instanceMatrix, copy = array.slice();
    assert.ok(count > 0, name);
    assert.equal(draw(mesh, new Vector3(0, 4, -130)), 0, name);
    mesh.getMatrixAt(count - 1, matrix);
    const corner = new Box3().setFromBufferAttribute(mesh.geometry.attributes.position).max.applyMatrix4(matrix);
    update(at, at);  // no translation since the last view
    assert.equal(draw(mesh, corner), count);
    assert.equal(mesh.instanceMatrix.version, version);
    assert.deepEqual(array, copy);
    assert.equal(mesh.castShadow, castShadow);
  }
  update(at.set(0, 10, 300), at);
  const grass = group.getObjectByName('body-grass');
  assert.equal(grass.count, 0);
  assert.equal(draw(grass, new Vector3(0, 10, 400)), 0);
  update(at.set(-130, 14, -201), at);
  assert.ok(!group.getObjectByName('body-trees').visible && !group.getObjectByName('body-far-trees').visible);
});

test('at the forest gate the eye grazes two grass cells but misses every blade', () => {
  const { group, update } = makeBodyLand(() => new MeshLambertMaterial(), {});
  const camera = new PerspectiveCamera(58.00937, 430 / 932, .1, 1000);
  const eye = camera.position.set(-67.46966169, 6.45965073, -207.678594);
  camera.lookAt(eye.clone().sub(new Vector3(.89158555, .16704217, .42091818)));
  camera.updateMatrixWorld();
  update(eye, eye);
  for (const name of ['body-grass', 'body-trees', 'body-far-trees']) {
    const mesh = group.getObjectByName(name), { count, castShadow } = mesh;
    assert.ok(count > 0);
    mesh.onBeforeRender(null, null, camera);
    assert.equal(mesh.count, 0, name);
    mesh.onAfterRender();
    mesh.onBeforeShadow();
    assert.equal(mesh.count, count);
    assert.equal(mesh.castShadow, castShadow);
  }
});

test('the Hearth keeps the same 210 trees for the eye and both distances, off the wreck coast', () => {
  const { group, update } = makeBodyLand(() => new MeshLambertMaterial(), {});
  const near = group.getObjectByName('body-trees'), far = group.getObjectByName('body-far-trees');
  assert.equal(near.count, 210);
  assert.equal(CROWNS.length, near.count);
  const poses = CROWNS.map(([x, z, lo, hi], i) => {
    const pose = near.instanceMatrix.array.slice(i * 16, i * 16 + 16);
    assert.ok(z >= -334);
    assert.equal(pose[12], Math.fround(x));
    assert.equal(pose[14], Math.fround(z));
    assert.ok(hearthView.eyeBlock(x, (lo + hi) / 2, z));
    return pose;
  });
  // Only a crown poked out of the cliff above the ship, hiding the rest of the tree.
  assert.ok(!hearthView.eyeBlock(-151.736, 10.2, -364.964));
  for (const eye of [new Vector3(-46, 10, -321), new Vector3(200, 10, -270)]) {
    update(eye, eye);
    const rows = { near: [], far: [] };
    for (const pose of poses) {
      const at = new Vector3().fromArray(pose, 12);
      rows[at.distanceTo(eye) < 100 ? 'near' : 'far'].push(...pose);
    }
    for (const [mesh, expected] of [[near, rows.near], [far, rows.far]]) {
      assert.equal(mesh.count * 16, expected.length);
      assert.deepEqual([...mesh.instanceMatrix.array.subarray(0, expected.length)], expected);
    }
  }
});

test('a villager who streams in stands hidden behind the stone one until readied; let go meanwhile, never shows', async () => {
  const later = () => new Promise(resolve => setImmediate(resolve));
  for (const leaves of [false, true]) {
    const figure = FIGURES.find(f => f.name === 'child'), group = new Group(), stand = new Group(), scene = new Group(), gone = [];
    const animations = ['stone', 'look'].map(name => new AnimationClip(name, 1, [new NumberKeyframeTrack('.rotation[y]', [0, 1], [0, 0])]));
    let ready, asked;
    const warm = model => new Promise(resolve => { asked = model; ready = resolve; });
    const people = makePeople(group, [{ figure, stand }], async () => ({ scene, animations }), o => gone.push(o), new Set(), null, warm);
    people.start();
    await later();
    assert.equal(asked.parent, group);
    assert.equal(asked.visible, false);
    assert.equal(stand.visible, true);
    if (leaves) people.dispose();
    ready();
    await later();
    assert.equal(asked.parent, leaves ? null : group);
    assert.equal(asked.visible, !leaves);
    assert.equal(stand.visible, leaves);
    assert.deepEqual(gone, leaves ? [scene] : []);
    if (!leaves) people.dispose();
  }
});

const file = await readFile(new URL('../public/hearth.glb', import.meta.url));

test('at two fires the child runs her loop round the well, stops and turns to him near; at four she stands home and rolls', async () => {
  const { childOnLoop, CHILD } = await import('../src/levels/isle/hearth/village.js');
  const figure = FIGURES.find(f => f.name === 'child'), group = new Group(), stand = new Group(), scene = new Group();
  const animations = ['stone', 'look', 'run', 'roll'].map((name, i) =>
    new AnimationClip(name, 1, [new NumberKeyframeTrack('.rotation[y]', [0, 1], [i, i])]));
  const people = makePeople(group, [{ figure, stand }], async () => ({ scene, animations }), null, new Set());
  people.start();
  await new Promise(resolve => setImmediate(resolve));
  const child = group.getObjectByName('HearthRig-child');
  const run = { part: 'hearth', lit: ['meadow', 'forest'], story: { childRun: 50 }, hero: { x: -30, z: -160 } };
  for (let i = 0; i < 240; i++) people.update(run, 2, 1 / 60);
  const on = childOnLoop(50);
  assert.ok(Math.abs(scene.rotation.y - 2) < 1e-6, 'run');
  assert.ok(Math.hypot(child.position.x - on.x, child.position.z - on.z) < 1e-6, 'where the rules have her');
  // He comes up to her: she stands and turns to him.
  Object.assign(run.hero, { x: on.x + CHILD.near - .5, z: on.z });
  for (let i = 0; i < 240; i++) people.update(run, 2, 1 / 60);
  assert.ok(Math.abs(scene.rotation.y - 1) < 1e-6, 'look');
  assert.ok(Math.abs(Math.sin(child.rotation.y) - 1) < 1e-3, `faces him: ${child.rotation.y}`);
  // Four fires: home by the fire, and a roll by her is answered.
  run.lit = ['meadow', 'forest', 'cave', 'shore'];
  for (let i = 0; i < 240; i++) people.update(run, 4, 1 / 60);
  assert.equal(child.position.x, figure.x);
  assert.equal(child.position.z, figure.z);
  people.roll(figure, 4);
  people.update(run, 4, .25);
  people.update(run, 4, .25);
  assert.ok(Math.abs(scene.rotation.y - 3) < 1e-6, 'roll');
  people.dispose();
});

test('fire pillars call live positions and use both fallbacks', () => {
  const at = { x: 2, y: 3, z: 4 }, run = { lit: ['meadow', 'forest'], fire: at };
  const pillars = makePillars({ parts: [{ name: 'meadow', fire: { ...at, x: 6 } }] }, [
    { name: 'meadow', fire: r => r.fire },
    { name: 'forest', fire: () => null, pillar: { ...at, x: 8 } }
  ], { uNight: { value: { x: 1 } }, uTime: { value: 0 } });
  const feet = pillars.mesh.geometry.getAttribute('aFoot');
  pillars.update(run, {});
  assert.equal(pillars.mesh.geometry.instanceCount, 2);
  assert.deepEqual(Array.from(feet.array.slice(0, 6)), [2, 3, 4, 8, 3, 4]);
  run.fire = { ...at, x: 5 };
  pillars.update(run, {});
  assert.equal(feet.getX(0), 5);
  run.fire = null;
  pillars.update(run, {});
  assert.equal(feet.getX(0), 6);
  pillars.dispose();
});
const gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
const houses = HOUSES.map((_, i) => [`House${i}`, `House${i}Glass`]);
const square = ['Paving', 'MapMeadow', 'MapForest', 'MapCave', 'MapShore'];
const props = ['SquareProps', 'TreeCrown', 'Pennants', 'Look2', 'Look3', 'Look4'];
const villagers = FIGURES.map(f => [`Villager${f.slot}`, `Villager${f.slot}Awake`]);
const unusedFigures = gltf.nodes.filter(n => /^Villager\d(?:Awake)?$/.test(n.name) && !villagers.flat().includes(n.name)).map(n => n.name);

function triangles(names) {
  return names.reduce((total, name) => {
    const node = gltf.nodes.find(n => n.name === name);
    assert.ok(node && Number.isInteger(node.mesh), `missing mesh node ${name}`);
    return total + gltf.meshes[node.mesh].primitives.reduce((count, p) => count + gltf.accessors[p.indices].count / 3, 0);
  }, 0);
}

test('hearth: the village shares one atlas and fits the stream budget', () => {
  const counts = houses.map(names => {
    const count = triangles(names);
    assert.ok(count <= 3500, `${names[0]}: ${count} triangles`);
    return count;
  });
  const tower = triangles(['Tower']), paving = triangles(square), things = triangles(props);
  const people = villagers.reduce((sum, [stone, awake]) => {
    const count = triangles([stone]);
    assert.equal(triangles([awake]), count, awake);
    assert.ok(count <= 1800, `${stone}: ${count} triangles`);
    return sum + 2 * count;
  }, 0);
  const total = counts.reduce((sum, count) => sum + count, 0) + tower + paving + things + people + triangles(unusedFigures);
  console.log(`hearth.glb: ${(file.length / 1e3).toFixed(0)} KB, ${total} triangles, biggest house ${Math.max(...counts)}, tower ${tower}, paving ${paving}, props ${things}, villagers ${people}`);
  assert.ok(tower <= 3000, `${tower} tower triangles`);
  assert.ok(paving <= 3300, `${paving} paving triangles`);
  assert.ok(things <= 18000, `${things} prop triangles`);
  assert.ok(total < 64000, `${total} triangles`);
  assert.ok(file.length < 2.5e6, `${file.length} bytes`);
  assert.deepEqual(gltf.nodes.filter(n => Number.isInteger(n.mesh)).map(n => n.name).sort(),
    [...houses.flat(), 'Tower', ...square, ...props, ...villagers.flat(), ...unusedFigures].sort());
  assert.equal(gltf.materials.length, 1);
  assert.equal(gltf.textures.length, 1);
});

const village = (async () => {
  // Geometry-only check in Node. The atlas pixels are not needed for the rays.
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 64, height: 64 });
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
})();

test('hearth: drawn plinths, steps, paving, seats and roof boards match walked heights', async () => {
  const { scene } = await village;
  const blocks = new Mesh(staticBlocks({ skip: { houses: true, tower: true, paving: true, props: true, people: true } }));
  blocks.name = 'Remaining village blocks';
  scene.add(blocks);
  scene.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  function support(name, { x, z }, y, tolerance, surface = name) {
    ray.ray.origin.set(x, y + tolerance + .001, z);
    ray.far = 2 * tolerance + .002;
    const hits = ray.intersectObject(scene.getObjectByName(name), false);
    assert.ok(hits.length, `${surface}: no drawn surface within ${tolerance} m of ${y.toFixed(3)} at ${x.toFixed(2)},${z.toFixed(2)}`);
  }
  const buildings = SHELLS.map((shell, i) => ({ ...shell, frame: HOUSES[i], name: houses[i][0] }));
  buildings.push({ ...TOWER_SHELL, name: 'Tower' });
  for (const { name, frame, plinth, stairs, boards } of buildings) {
    for (const [i, rect] of [plinth, ...stairs].entries()) {
      if (!rect) continue;
      for (const u of [.03, .22, .5, .78, .97]) for (const v of [.03, .3, .6, .97]) {
        const point = out(frame, rect.a0 + (rect.a1 - rect.a0) * u, rect.f0 + (rect.f1 - rect.f0) * v);
        support(name, point, rect.top, .15, `${name} foundation ${i}`);
      }
    }
    for (const [i, { pose, hl, hw }] of boards.entries()) {
      for (const u of [-.97, -.8, -.5, 0, .5, .8, .97]) for (const v of [-.97, -.8, -.5, 0, .5, .8, .97]) {
        const a = u * hl, s = v * hw;
        support(name, world(pose, a, s), heightAt(pose, a, s), .10, `${name} board ${i}`);
      }
    }
  }
  for (const { pose, hl, hw, plank } of PLANK_BOARDS) {
    for (const u of [-.97, -.5, 0, .5, .97]) {
      support(blocks.name, world(pose, u * hl, .95 * hw), heightAt(pose, u * hl, .95 * hw), .10, `plank ${plank}`);
    }
  }
  for (const [r, y] of [[3.8, PAVING.steps[1].y], [7.73, PAVING.steps[1].y],
    [7.95, PAVING.steps[0].y], [8.6, PAVING.steps[0].y], [9.1, PAVING.y], [13.43, PAVING.y]]) {
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12;
      support('Paving', { x: SQUARE.x + r * Math.cos(a), z: SQUARE.z + r * Math.sin(a) }, y, .15);
    }
  }
  for (const seat of SEATS) {
    for (const t of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
      support('SquareProps', { x: seat.x + .9 * seat.r * Math.cos(t), z: seat.z + .9 * seat.r * Math.sin(t) },
        PAVING.steps.at(-1).y + seat.h, .08, 'sitting stone');
    }
  }
  // Use the same walked points as check.py to catch trim or low eaves over the player's path.
  const points = groundPoints('hearth');
  const bodies = [...buildings.map(({ name }) => name), ...props, ...villagers.map(([stone]) => stone)]
    .map(name => {
      const mesh = scene.getObjectByName(name);
      return { mesh, box: new Box3().setFromObject(mesh, true) };
    });
  const candidates = [];
  ray.far = 1.2;
  for (const [x, z, y] of points) {
    ray.ray.origin.set(x, y + 1.8, z);
    candidates.length = 0;
    for (const { mesh, box } of bodies) {
      if (x >= box.min.x && x <= box.max.x && z >= box.min.z && z <= box.max.z &&
          y + .6 <= box.max.y && y + 1.8 >= box.min.y) candidates.push(mesh);
    }
    const [hit] = ray.intersectObjects(candidates, false);
    assert.ok(!hit, hit && `${hit.object.name} is ${(hit.point.y - y).toFixed(2)} m above walked ground at ${x},${z}`);
  }
});

test('hearth: the full picture shows only the three stone stand-ins when optional models are missing', async () => {
  const hearth = await village;
  const stage = new Group();
  const asked = [];
  const optionalModel = async name => { asked.push(name); throw new Error('File missing'); };
  const full = await hearthView.load({ group: stage, toon, optionalModel }, { hearth }, async () => {});
  assert.deepEqual(asked, []);
  hearthView.show(full, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(asked.sort(), ['villager-child', 'villager-heart', 'villager-warmer']);
  const batch = name => full.group.getObjectByName(name);
  const assertSlots = (name, counts) => {
    const { index, attributes: { aSlot } } = batch(name).geometry, actual = new Array(counts.length).fill(0);
    const slotAt = i => aSlot.getX(index?.getX(i) ?? i);
    for (let i = 0; i < (index?.count ?? aSlot.count); i += 3) {
      const slot = slotAt(i);
      assert.equal(slot, slotAt(i + 1), name);
      assert.equal(slot, slotAt(i + 2), name);
      actual[slot]++;
    }
    assert.deepEqual(actual, counts, name);
  };
  assert.equal(batch('HearthHouses').geometry.index.count / 3, triangles(['Tower', ...houses.map(([house]) => house)]));
  for (const [i, f] of FIGURES.entries()) {
    assert.equal(batch(`HearthStone-${f.name}`).geometry.index.count / 3, triangles([villagers[i][0]]));
  }
  assertSlots('HearthMap', [0, 1, 2, 3].map(i => triangles([square[i + 1]])));
  assertSlots('HearthGlass', WAKE.map(i => triangles([houses[i][1]])));
  assertSlots('HearthSquare', [triangles(['Paving', 'SquareProps']), 0, ...[2, 3, 4].map(n => triangles([`Look${n}`]))]);
  assertSlots('HearthDoors', doorBlocks().map(({ geometry }) => {
    const count = geometry.attributes.position.count / 3;
    geometry.dispose();
    return count;
  }));
  assert.deepEqual(full.group.children.filter(mesh => mesh.castShadow).map(mesh => mesh.name),
    ['HearthHouses', ...FIGURES.map(f => `HearthStone-${f.name}`), 'TreeCrown']);
  assert.equal(full.group.children.length, 14);
  assert.ok(!full.group.children.some(mesh => /^Villager\d|^House\d|^Look\d/.test(mesh.name)));

  const stone = new Box3();
  for (const [name] of villagers) stone.expandByObject(hearth.scene.getObjectByName(name), true);
  const merged = new Box3();
  for (const f of FIGURES) merged.expandByObject(batch(`HearthStone-${f.name}`), true);
  assert.ok(stone.min.distanceTo(merged.min) < .001 && stone.max.distanceTo(merged.max) < .001);

  for (const lit of [[], ['meadow'], ['meadow', 'shore'], ['meadow', 'shore', 'cave'], ['meadow', 'shore', 'cave', 'forest'], []]) {
    const look = lit.length;
    hearthView.update(full, { part: 'hearth', lit, story: { kindled: look > 0 } });
    assert.equal(full.looks.uLook.value, look);
    assert.equal(full.flame.visible, look > 0);
    const strength = look === 1 ? 1 : look === 2 ? .4 : 0;
    assert.equal(full.mist.mesh.material.uniforms.uStrength.value, strength);
    assert.equal(full.mist.mesh.visible, strength > 0);
    if (look) assert.equal(full.flame.scale.x, .5 + 1.1 * (FIRE_LIGHT[look] / FIRE_LIGHT.at(-1)));
    assert.deepEqual([...full.uLit.value], Object.keys(MAP_QUARTERS).map(part => +lit.includes(part)));
    for (const f of FIGURES) assert.equal(batch(`HearthStone-${f.name}`).visible, true);
    assert.equal(full.group.children.some(child => child.name.startsWith('HearthRig-')), false);
  }
  const morning = { part: 'hearth', lit: ['meadow'], story: { kindled: true } };
  hearthView.update(full, morning, { dt: 1, calm: false });
  hearthView.update(full, morning, { dt: 1, calm: true });
  assert.equal(full.mist.mesh.material.uniforms.uDrift.value, 1);
  hearthView.update(full, { part: 'hearth', gates: { [`door-${full.doors[1]}`]: 'open' } });
  assert.deepEqual([...full.uOpen.value], [0, 1, 0]);
  assert.equal(full.doorMesh.visible, true);
  hearthView.update(full, { parts: { hearth: { gates: Object.fromEntries(full.doors.map(d => [`door-${d}`, 'open'])) } } });
  assert.deepEqual([...full.uOpen.value], [1, 1, 1]);
  assert.equal(full.doorMesh.visible, false);

  hearthView.show(full, true);
  assert.equal(full.looks.uPoolMap.value, full.texture);
  const pixels = full.texture.image.data;
  for (const channel of [0, 1, 2]) {
    assert.ok(pixels.some((value, i) => i % 4 === channel && value > 127), `missing pool at look ${channel + 1}`);
  }
  hearthView.drop(full);
  assert.equal(full.looks.uPoolMap.value, null);
  assert.equal(stage.children.length, 0);
});

test('hearth: the eye stays out from under the wider book cottage roof', () => {
  const { pose, hl } = SHELLS[3].boards[0], a = -.98 * hl;
  const { x, z } = world(pose, a, 0), top = heightAt(pose, a, 0);
  assert.equal(hearthView.eyeBlock(x, top - .05, z), 'eave');   // out past the wall: the eye's line may pass here, the eye never stops here
  assert.equal(hearthView.eyeBlock(x, top + .31, z), false);
});

test('hearth: the eye stays out of the old tree crown', () => {
  assert.equal(hearthView.eyeBlock(TREE.x, 2 + TREE.crown.y0 + .5, TREE.z), true);
  assert.equal(hearthView.eyeBlock(TREE.x, 2 + TREE.crown.y1 + .5, TREE.z), false);
});

test('hearth: the always-drawn picture builds (the body land, its tufts and trees): npm test loads no scene otherwise', () => {
  const built = hearthView.build({ toon: () => new MeshLambertMaterial(), cue: () => {} });
  assert.ok(built.group.children.length > 0);
});
