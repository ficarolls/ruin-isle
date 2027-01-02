import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { bake, BLOWS, lifted, makeHorde, SKIN, tossed } from '../src/view/horde.js';
import { addEnemy } from '../src/enemies.js';
import { makeEffects } from '../src/view/effects.js';
import { createRun, step } from '../src/sim.js';

const HUSK = new URL('../public/husk.glb', import.meta.url);

function gltfOf(url) {
  const data = readFileSync(url), size = data.readUInt32LE(12);
  return JSON.parse(data.subarray(20, 20 + size).toString('utf8'));
}

const CLIPS = ['Idle', 'Walk', 'Hit', 'Die', 'Rise', 'Claw', 'Flurry', 'Pounce', 'Cleave', 'Thrust', 'Spin'];

test('the husk keeps to its budget: small file, few triangles and bones, all 11 motions of the crowd', () => {
  assert.ok(statSync(HUSK).size <= 300 * 1024, `${statSync(HUSK).size} bytes`);
  const gltf = gltfOf(HUSK);
  const triangles = gltf.meshes.flatMap(m => m.primitives).reduce((sum, p) => sum + gltf.accessors[p.indices].count / 3, 0);
  assert.ok(triangles <= 1500, `${triangles} triangles`);
  assert.equal(gltf.meshes.length, 1);
  assert.equal(gltf.materials.length, 1, 'one material: mask and body in one');
  assert.ok(gltf.skins[0].joints.length <= 24, `${gltf.skins[0].joints.length} bones`);
  for (const clip of CLIPS) assert.ok(gltf.animations.some(a => a.name === clip), clip);
  for (const blow of Object.values(BLOWS)) assert.ok(CLIPS.includes(blow.clip), blow.clip);
  // The baked bones of every frame of every clip: rows of 22 bones x 3 texels x 16 bytes, under a megabyte.
  const frames = gltf.animations.reduce((sum, a) => {
    const input = gltf.accessors[a.samplers[0].input];
    return sum + Math.round(input.max[0] * 30) + 1;
  }, 0);
  const bytes = frames * gltf.skins[0].joints.length * 3 * 16;
  assert.ok(bytes <= 1024 * 1024, `${bytes} bytes of baked bones`);
  // The blade is part of the one mesh: its vertices carry COLOR_0, shown on soldiers only.
  assert.ok(gltf.meshes[0].primitives[0].attributes.COLOR_0 !== undefined, 'blade marked');
});

/** A two-bone stand-in for the husk: a bar whose top bone turns a quarter in its one clip. */
function fakeHusk() {
  const root = new THREE.Bone(), top = new THREE.Bone();
  root.name = 'root';
  top.name = 'top';
  top.position.y = 1;
  root.add(top);
  const geometry = new THREE.BoxGeometry(.2, 2, .2).translate(0, 1, 0), count = geometry.attributes.position.count;
  const index = new Float32Array(count * 4), weight = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const high = geometry.attributes.position.getY(i) > 1.5;
    index[i * 4] = high ? 1 : 0;
    weight[i * 4] = 1;
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  const scene = new THREE.Group();
  scene.add(root, mesh);
  scene.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([root, top]));
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  const clips = CLIPS.map(name => new THREE.AnimationClip(name, 1, [
    new THREE.QuaternionKeyframeTrack('top.quaternion', [0, 1], [0, 0, 0, 1, ...turn.toArray()])
  ]));
  return { scene, animations: clips };
}

test('the baked texture holds each bone as three.js would skin it, turned to look down +Z', () => {
  const { texture, clips, bones } = bake(fakeHusk());
  assert.equal(bones, 2);
  const row = (clip, frame, bone) => {
    const at = ((clips[clip].row + frame) * bones * 3 + bone * 3) * 4, d = texture.image.data;
    return new THREE.Matrix4().set(...d.slice(at, at + 4), ...d.slice(at + 4, at + 8), ...d.slice(at + 8, at + 12), 0, 0, 0, 1);
  };
  // At rest the top bone does nothing but the turn to +Z; at the clip's end it has turned the tip a quarter round.
  const face = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
  const rest = row('Idle', 0, 1), end = row('Idle', clips.Idle.frames - 1, 1);
  for (let i = 0; i < 16; i++) assert.ok(Math.abs(rest.elements[i] - face.elements[i]) < 1e-5);
  const tip = new THREE.Vector3(0, 2, 0).applyMatrix4(end);
  // Turned about z at the joint the tip lands at (-1, 1, 0); the turn to +Z takes that to (0, 1, -1).
  assert.ok(tip.distanceTo(new THREE.Vector3(0, 1, -1)) < 1e-4, `tip at ${tip.toArray()}`);
});

function compiled(material, lib) {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader };
  material.onBeforeCompile(shader);
  return shader;
}

test('the crowd is one mesh in one draw, and its shadow takes the same pose from the same bones', () => {
  const horde = makeHorde(fakeHusk(), 26, () => 0), { mesh } = horde;
  assert.ok(mesh.isInstancedMesh);
  assert.equal(mesh.count, 0);
  assert.ok(!Array.isArray(mesh.material), 'one material, one draw in the world');
  assert.ok(mesh.castShadow && mesh.customDepthMaterial, 'one more draw in the sun\'s shadow, posed');
  const picture = compiled(mesh.material, 'lambert'), shadow = compiled(mesh.customDepthMaterial, 'depth');
  for (const shader of [picture, shadow]) {
    assert.ok(shader.vertexShader.includes(SKIN), 'the same skinning');
    assert.ok(shader.vertexShader.includes('transformed = (crowd * vec4(transformed, 1.)).xyz;'), 'places the vertex');
    assert.ok(shader.uniforms.uBones.value === horde.texture, 'reads the same bones');
  }
  assert.ok(picture.vertexShader.indexOf('objectNormal = mat3(crowd)') < picture.vertexShader.indexOf('#include <defaultnormal_vertex>'), 'normals turn with it');
  // The baked bones are found where memory is counted and freed: in the material's own uniforms.
  assert.ok(mesh.material.userData.uniforms.uBones.value === horde.texture, 'body retains the bone texture');
  assert.ok(mesh.customDepthMaterial.userData.uniforms.uBones.value === horde.texture, 'shadow retains the bone texture');
});

test('a crowd above Tavi keeps its own footing until the stage can see the ramp', t => {
  const run = createRun({ level: 'isle', seed: 7 });
  run.enemies = [];
  let ground = null;
  const horde = makeHorde(fakeHusk(), 4, () => ground), matrix = new THREE.Matrix4();
  t.after(() => horde.reset());
  const heights = [-6.64, -6.8, -6.95, -5];
  const foes = heights.map((y, i) => addEnemy(run, i === 3 ? 'soldier' : 'husk', { x: i, y, z: 0 }, 'spawn', []));
  function feet() {
    horde.update(run, 1, 1 / 60);
    assert.equal(horde.mesh.count, 4);
    return foes.map((_, i) => {
      horde.mesh.getMatrixAt(i, matrix);
      return matrix.elements[13];
    });
  }
  assert.deepEqual(feet(), heights.map(Math.fround));
  ground = 0;
  assert.deepEqual(feet(), [0, 0, 0, 0]);
  ground = null;
  delete foes[3].y;
  tossed.set(foes[0].id, { t: .5, life: 1, h: 2 });
  foes[1].juggle = run.tick + 30;
  const raised = feet();
  assert.equal(raised[0], Math.fround(heights[0] + 2));
  assert.equal(raised[1], Math.fround(heights[1] + lifted.get(foes[1].id)));
  assert.equal(raised[3], 0);
});

for (const level of ['isle', 'vigil']) {
  test(`the empty crowd leaves both passes and returns on the next wave in ${level}`, t => {
    const horde = makeHorde(fakeHusk(), 26, () => 0), { mesh } = horde;
    t.after(() => horde.reset());
    const run = createRun({ level, step: level === 'vigil' ? 'horde' : undefined, seed: 4 });
    const scene = new THREE.Scene().add(mesh), depth = mesh.customDepthMaterial;
    function check(n) {
      let world = 0, shadows = 0;
      scene.traverseVisible(o => {
        if (o !== mesh) return;
        world++;
        if (o.castShadow && o.customDepthMaterial === depth) shadows++;
      });
      assert.equal(mesh.count, n);
      assert.equal(mesh.visible, n > 0);
      assert.equal(world, Number(n > 0));
      assert.equal(shadows, world);
    }
    function draw(n) {
      horde.update(run, 1, 1 / 60);
      check(n);
    }
    check(0);
    run.enemies = [];
    draw(0);
    if (level === 'vigil') {
      Object.assign(run.story, { wave: 2, waveAt: run.tick + 1 });
      for (let i = 0; i < 90; i++) step(run, {});
      draw(24);
    } else {
      addEnemy(run, 'husk', { x: 2, y: 0, z: 0 }, 'spawn', []);
      addEnemy(run, 'soldier', { x: 3, y: 0, z: 0 }, 'spawn', []);
      draw(2);
    }
    const wave = run.enemies;
    run.enemies = [];
    draw(0);
    run.enemies = wave;
    draw(wave.length);
    horde.reset();
    check(0);
    draw(wave.length);
  });
}

test('a full third wave fills the instances, and the dead leave them', () => {
  const horde = makeHorde(fakeHusk(), 26, () => 0), run = createRun({ level: 'vigil', step: 'horde', seed: 4 });
  run.enemies = [];
  Object.assign(run.story, { wave: 2, waveAt: run.tick + 1 });
  for (let i = 0; i < 90; i++) step(run, { x: 0, z: 0 });
  horde.update(run, 1, 1 / 60);
  assert.equal(horde.mesh.count, 24);
  // The burned stay drawn while they turn to ash, then leave with their bodies.
  for (const e of run.enemies.slice(5)) Object.assign(e, { hp: 0, state: 'dead', stateTick: 0, stateTicks: 40 });
  horde.update(run, 1, 1 / 60);
  assert.equal(horde.mesh.count, 24);
  for (let i = 0; i < 45; i++) step(run, { x: 0, z: 0 });
  horde.update(run, 1, 1 / 60);
  assert.equal(horde.mesh.count, run.enemies.length);
  assert.ok(run.enemies.length <= 5);
});

test('a whole wave burned at once fits the shared particle pool', () => {
  const effects = makeEffects();
  effects.place({ ground: () => 0 });
  const run = createRun({ level: 'vigil', step: 'horde', seed: 4 });
  for (let i = 0; i < 24; i++) {
    effects.event({ type: 'kill', id: i, enemyType: i < 2 ? 'soldier' : 'husk', x: Math.sin(i) * 6, z: Math.cos(i) * 6, fire: true, flare: true }, run);
  }
  const used = effects.bits.all.length;
  assert.ok(used > 0 && used <= 420 * .7, `${used} of 420 particles`);
});

test('warnings are drawn on the ground of the meadow, and nowhere on the vigil\'s', () => {
  for (const [level, step_, shown] of [['meadow', 'grass', true], ['vigil', 'horde', false]]) {
    const effects = makeEffects();
    effects.place({ ground: () => 0 });
    const run = createRun({ level, step: step_, seed: 2 });
    run.marks = [{ kind: 'circle', x: run.hero.x, z: run.hero.z, r: 1, total: 50, t: 10, due: run.tick + 40, id: 999, fx: 0, fz: 1 }];
    const camera = new THREE.PerspectiveCamera();
    effects.update(run, { mix: 1, hero: run.hero, dt: 1 / 60, tall: 800, camera, real: 1 / 60, time: 0, tier: { index: 0 } });
    const marks = effects.group.children.filter(o => o.isMesh && o.material?.uniforms?.uKind);
    assert.equal(marks.some(m => m.visible), shown, level);
  }
});
