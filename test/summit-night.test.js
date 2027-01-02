import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import '../src/levels/index.js';
import { seats, land, slabs, rails } from '../src/levels/summit/index.js';
import { makeWarmUp } from '../src/view/warm.js';
import { plainTemple } from '../src/view/stages/summit/index.js';
import { camp, campShot } from '../src/view/stages/summit/cast.js';
import { threshold } from '../src/view/stages/summit/camp.js';
import { headlands } from '../src/view/stages/summit/landscape.js';
import { stoneStream, leadOf } from '../src/view/stages/summit/stone.js';
import { asset } from '../tools/dawn-model.mjs';

const files = {};
for (const name of ['hero', 'granny', 'pip', 'dorn', 'mirel', 'nib', 'watcher', 'vigil', 'guardian', 'shadow']) {
  files[name] = await asset(name);
}
const scene = () => ({ hero: { x: -5.4, z: 100, state: 'move' }, stepName: 'camp', tick: 0, story: {},
  friends: { odd: 'helped', pip: 'helped', dorn: 'helped', mirel: 'helped', nib: 'awake' } });

test('the camp also works without a skeleton or painted eyes', () => {
  const plain = Object.fromEntries(Object.keys(files).map(k => [k, { scene: new T.Group(), animations: [] }]));
  const root = new T.Group(), draw = camp(root, plain, seats), run = scene();
  for (const guests of [[], ['pip', 'mirel'], seats.map(s => s.name)]) {
    for (const { name } of seats) run.friends[name] = guests.includes(name) ? 'helped' : 'awake';
    run.friends.nib = guests.length ? 'awake' : 'gone';
    draw(run, true);
    const marks = root.getObjectByName('Warm grass').material.uniforms.footprints.value;
    assert.equal(marks.filter(v => v.w > 0).length, 3 * (1 + guests.length + Number(!!guests.length)));
    draw(run, false);
    assert.equal(root.getObjectByName('Summit hero').visible, false);
  }
});

test('both soles of the held Nib rest on the turf and leave with their shadows', () => {
  const root = new T.Group(), draw = camp(root, files, seats), run = scene();
  draw(run, true);
  root.updateMatrixWorld(true);
  const nib = root.getObjectByName('Summit nib'), body = nib.getObjectByName('NibBody');
  const grass = root.getObjectByName('Warm grass'), spots = grass.material.uniforms.footprints.value.slice(-3);
  assert.ok(body.skeleton !== files.nib.scene.getObjectByName('NibBody').skeleton, 'private pose');
  const feet = [[], []], { position, skinIndex, skinWeight } = body.geometry.attributes;
  const p = new T.Vector3();
  // Independently identify each foot by its weights, not the nearest toe.
  for (let i = 0; i < position.count; i++) {
    body.getVertexPosition(i, p).applyMatrix4(body.matrixWorld);
    assert.ok(p.y >= grass.position.y - .00001, 'skin below turf');
    if (p.y > grass.position.y + .06) continue;
    const weights = [0, 0];
    for (let j = 0; j < 4; j++) {
      const bone = body.skeleton.bones[skinIndex.getComponent(i, j)];
      if (/(Left|Right)(Foot|Toe|Leg)/.test(bone?.name)) weights[Number(bone.name.includes('Right'))] += skinWeight.getComponent(i, j);
    }
    if (Math.max(...weights) > .45) feet[Number(weights[0] < weights[1])].push(p.clone());
  }
  feet.forEach((foot, side) => {
    const bottom = Math.min(...foot.map(p => p.y)), spot = spots[side + 1];
    assert.ok(bottom - grass.position.y < .012, 'raised sole ' + side);
    const patch = foot.filter(p => p.y < bottom + .012);
    const center = patch.reduce((v, q) => v.add(q), new T.Vector3()).divideScalar(patch.length);
    assert.ok(spot.w > 0 && Math.hypot(spot.x - center.x, spot.y - center.z) < .025, 'contact ' + side);
  });
  for (const name of ['door', 'nib']) {
    run.story.assists = { [name]: {} };
    draw(run, false);
    assert.ok(!nib.visible && spots.every(s => !s.w), name);
    run.story.assists = {};
    draw(run, false);
    assert.ok(nib.visible && spots.every(s => s.w > 0), 'back');
  }
});

test('the Watcher has two separate eyes on his own material', () => {
  const root = new T.Group(), original = files.watcher.scene.getObjectByName('WatcherBody');
  camp(root, files, seats);
  const body = root.getObjectByName('WatcherBody'), shader = { ...T.ShaderLib.standard, uniforms: {} };
  assert.ok(body.material !== original.material && body.geometry.attributes._eyes, 'private eye mask material');
  body.material.onBeforeCompile(shader);
  const a = shader.uniforms.leftSocket.value, b = shader.uniforms.rightSocket.value;
  assert.ok(a.z > 0 && a.w > 0 && b.z > 0 && b.w > 0 && a.x + a.z < b.x - b.z, 'eye sockets');
});

test('the seated cast and stool clear the frame in landscape and portrait', () => {
  const root = new T.Group(), draw = camp(root, files, seats), run = scene();
  const rig = { camera: new T.PerspectiveCamera(), shot: { at: new T.Vector3(), to: new T.Vector3() }, turns: 0 };
  const p = new T.Vector3(), c = rig.camera;
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    c.aspect = w / h;
    for (const [x, z] of [[-5.4, 100], [-6, 99.35], [-6, 101], [-4.45, 99.35], [-4.45, 101]]) {
      const shot = campShot();
      Object.assign(run.hero, { x, z });
      shot(run, rig);
      run.tick += 45;
      assert.ok(shot(run, rig));
      c.position.copy(rig.shot.at);
      c.lookAt(rig.shot.to);
      c.fov = rig.shot.lens;
      c.updateMatrixWorld(true);
      c.updateProjectionMatrix();
      draw(run, true);
      root.updateMatrixWorld(true);
      for (const id of ['hero', 'granny', 'pip', 'dorn', 'mirel', 'nib']) {
        let gap = Infinity;
        root.getObjectByName('Summit ' + id).traverseVisible(o => {
          if (!o.isMesh) return;
          o.skeleton?.update();
          for (let i = 0; i < o.geometry.attributes.position.count; i++) {
            o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld).project(c);
            gap = Math.min(gap, (1 - Math.abs(p.x)) * w / 2, (1 - Math.abs(p.y)) * h / 2);
          }
        });
        assert.ok(Number.isFinite(gap) && gap >= 8, [w, x, z, id, gap].join(' '));
      }
    }
  }
});

test('the threshold clears from the middle, never closes on a resumed wave', () => {
  const root = new T.Group(), gate = threshold(root), m = root.getObjectByName('Threshold clasp');
  const a = m.geometry.attributes.position;
  function high(from, to) {
    let top = -Infinity;
    for (let i = 0; i < a.count; i++) if (Math.abs(a.getX(i)) >= from && Math.abs(a.getX(i)) <= to) top = Math.max(top, a.getY(i));
    return top;
  }
  const closed = { stepName: 'camp' }, opening = { stepName: 'wave1', stepTick: 6 };
  gate.draw(closed);
  assert.ok(m.visible && high(0, .33) > .53);
  gate.draw(opening);
  assert.ok(m.visible && high(0, .33) < .005 && high(8.2, 9) > .32);
  const version = a.version;
  gate.draw(opening);
  assert.equal(a.version, version);
  gate.draw({ stepName: 'wave1', stepTick: 16 });
  assert.ok(!m.visible);
  gate.draw(closed);
  assert.ok(m.visible && high(0, .33) > .53);
  gate.reset();
  gate.draw(opening);
  assert.ok(!m.visible);
});

test('late masonry keeps the gap, full bounds and the same beacon triggers', async t => {
  const root = new T.Group(), { group: plain } = plainTemple(new T.BoxGeometry());
  const run = { level: 'summit', stepName: 'camp' };
  headlands(root);
  root.add(plain);
  const ready = Promise.withResolvers(), flush = () => new Promise(resolve => setImmediate(resolve));
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async url => {
    if (url === './shadow.glb') await ready.promise;
    return files[url.slice(2, -4)];
  });
  const stream = stoneStream(root, plain, () => {});
  t.after(() => stream.dispose());
  const halls = () => {
    let n = 0;
    root.traverseVisible(o => { if (o.name === 'Summit sanctuary') n++; });
    return n;
  };
  stream.update(run, 100, null);
  await flush();
  assert.ok(plain.visible && !root.getObjectByName('Summit stone'));
  assert.equal(halls(), 1);
  checkGap(root);
  ready.resolve();
  await flush();
  assert.ok(!plain.visible && root.getObjectByName('Summit stone'));
  const flames = root.getObjectByName('Lit sanctuary bowls');
  for (const [closest, lead, count] of [[100, null, 0], [79, null, 0], [78, null, 2],
    [60, null, 4], [60, leadOf({ door: {} }), 6], [31, null, 8], [0, leadOf({ watcher: {} }), 8], [100, null, 0]]) {
    stream.update(run, closest, lead);
    assert.equal(flames.count, count);
  }
  const batches = [];
  root.traverse(o => { if (o.isInstancedMesh && o.frustumCulled) batches.push(o); });
  assert.ok(batches.length >= 8 + 4);
  warmBounds(root, batches);
  assert.ok(!plain.visible);
  assert.equal(halls(), 0);
  checkGap(root);
});

function warmBounds(root, batches) {
  const counts = batches.map(m => m.count);
  const bounds = batches.map(m => m.boundingSphere?.clone());
  let sorted = false;
  const renderer = {
    shadowMap: {}, getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    setRenderTarget() {}, compile: () => new Set(), initTexture() {},
    render() {
      for (const mesh of batches) {
        assert.equal(mesh.count, 1);
        if (!mesh.boundingSphere) mesh.computeBoundingSphere();
      }
      sorted = true;
    }
  };
  makeWarmUp({ renderer, scene: root, eye: new T.PerspectiveCamera(), target: () => null }).now(batches, { live: true });
  assert.ok(sorted);
  const matrix = new T.Matrix4();
  for (const [i, mesh] of batches.entries()) {
    assert.equal(mesh.count, counts[i]);
    const bound = mesh.boundingSphere;
    assert.ok(bounds[i]?.equals(bound), 'whole bounds before and after warm ' + i);
    for (let j = 0; j < mesh.count; j++) {
      mesh.getMatrixAt(j, matrix);
      const sphere = mesh.geometry.boundingSphere.clone().applyMatrix4(matrix);
      assert.ok(bound.center.distanceTo(sphere.center) + sphere.radius <= bound.radius + .00001, 'partial batch ' + i);
    }
  }
}

function checkGap(root) {
  root.updateMatrixWorld(true);
  for (const x of [-2, 0, 2]) for (const z of [76.1, 79, 81.99]) {
    const ray = new T.Raycaster(new T.Vector3(x, 1, z), new T.Vector3(0, -1, 0), 0, 1.1);
    assert.equal(land(x, z), null);
    assert.equal(ray.intersectObject(root, true).length, 0, 'false walking surface');
  }
}

test('plain stone preserves each box and limits partial views to four static draws', () => {
  const box = new T.BoxGeometry(), { group } = plainTemple(box);
  const bases = [74, 56, 42, 28].flatMap(z => [-4.9, 4.9].map(x => [x, z]));
  const expected = [
    ['slabs', 0x918198, slabs.map(s => [s.x, s.y - 1, (s.z0 + s.z1) / 2, s.w, 2, s.z1 - s.z0])],
    ['rails', 0x6a627e, rails.map(r => [r.x, .5, r.z, r.hx * 2, 1, r.hz * 2])],
    ['pillars', 0x413750, bases.map(([x, z]) => [x, -4.625, z, 1.6, 10.75, 1.6])],
    ['caps', 0x806781, bases.map(([x, z]) => [x, .89, z, 1.75, .28, 1.75])]
  ];
  const batches = group.children.filter(o => o.isInstancedMesh);
  assert.deepEqual(batches.map(o => o.count), [42, 6, 8, 8]);
  warmBounds(group, batches);
  checkGap(group);
  // A tight view straight down on the first slab used to submit just one box.
  const eye = new T.OrthographicCamera(-1, 1, 1, -1, .1, 12);
  eye.position.set(0, 6, 100.5);
  eye.rotation.x = -Math.PI / 2;
  eye.updateMatrixWorld();
  const view = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
  const old = new T.Mesh(box), actual = new T.Matrix4(), triangles = box.index.count / 3;
  let before = 0, after = 0, total = 0;
  for (const [name, color, rows] of expected) {
    const batch = group.getObjectByName('Summit plain ' + name), mat = batch.material;
    assert.ok(batch.geometry === box && batch.receiveShadow && !batch.castShadow && batch.frustumCulled, name);
    assert.ok(mat.isMeshStandardMaterial && mat.color.getHex() === color && mat.emissive.getHex() === color &&
      mat.emissiveIntensity === .27 && mat.roughness === .9, name);
    const visible = view.intersectsObject(batch);
    total += triangles * batch.count;
    if (visible) after += triangles * batch.count;
    rows.forEach(([x, y, z, w, h, d], i) => {
      old.position.set(x, y, z);
      old.scale.set(w, h, d);
      old.updateMatrixWorld();
      batch.getMatrixAt(i, actual);
      assert.ok(actual.elements.every((v, k) => v === Math.fround(old.matrixWorld.elements[k])), name + ' ' + i);
      if (view.intersectsObject(old)) {
        assert.ok(visible, name);
        before += triangles;
      }
    });
  }
  assert.deepEqual([before, after, total], [12, 504, 768]);
});

test('one plain sanctuary frames a recessed, closed arch at the top of the stair', () => {
  const { group } = plainTemple(new T.BoxGeometry());
  group.updateMatrixWorld(true);
  const hall = group.getObjectByName('Summit sanctuary');
  const { geometry, material } = hall;
  assert.ok(material.isMeshBasicMaterial && material.vertexColors && material.side === T.FrontSide);
  assert.ok(!material.transparent && !hall.castShadow && !geometry.groups.length && !hall.children.length);
  assert.ok(geometry.index.count / 3 <= 600 && geometry.boundingSphere?.radius > 0);
  const probe = (x, height) => {
    const ray = new T.Raycaster(new T.Vector3(x, 18 + height, -60), new T.Vector3(0, 0, -1));
    const hit = ray.intersectObject(hall)[0];
    assert.ok(hit, 'sky through stone ' + [x, height]);
    const { a, b, c } = hit.face;
    const rgb = T.Triangle.getInterpolatedAttribute(geometry.attributes.color, a, b, c, hit.barycoord, new T.Vector3());
    return { z: hit.point.z, rgb };
  };
  const center = probe(.1, 3), edge = probe(2.3, 3);
  assert.ok(center.z < -68.1 && center.rgb.x > center.rgb.y && center.rgb.y > center.rgb.z);
  assert.ok(edge.rgb.x < center.rgb.x / 2 && probe(.1, 7).rgb.x < center.rgb.x / 2);
  assert.ok(probe(0, 3).rgb.x < center.rgb.x / 2, 'closed leaves');
  for (const side of [-1, 1]) {
    assert.ok(probe(side * 2.45, 4).z < -68.1 && probe(side * 2.55, 4).z > -68.1);
    assert.ok(probe(side * 2, 7.8).z > -68.1, 'arched shoulders');
    probe(side * 11.6, 30);
    for (const h of [-2, -.1, .1, 6, 12]) probe(side * 6, h);
  }
  assert.ok(probe(.1, 8.35).z < -68.1 && probe(.1, 8.45).z > -68.1);
  probe(0, 33);
  assert.equal(land(0, -65.1), null);
});

test('the sanctuary clears the stair and a full orbit at the rear of the court', () => {
  const { group } = plainTemple(new T.BoxGeometry());
  group.updateMatrixWorld(true);
  const hall = group.getObjectByName('Summit sanctuary');
  const { position } = hall.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const p = hall.localToWorld(new T.Vector3().fromBufferAttribute(position, i));
    const floor = land(p.x, p.z);
    assert.ok(floor === null || p.y < floor, 'intrusion at ' + i);
  }
  const ray = new T.Raycaster();
  for (const length of [7.6, 10.5]) {
    for (const z of [-15.5, -33.5, -50.5]) {
      const eye = new T.Vector3(0, land(0, z) + 3.7, z + length);
      const aim = new T.Vector3(.15, 28, -68.1);
      ray.set(eye, aim.sub(eye).normalize());
      assert.ok(ray.intersectObject(group)[0]?.object === hall, 'arch hidden from ' + z);
    }
    for (const x of [-13, -2.5, 0, 2.5, 13]) for (const z of [-65, -64, -58, -51]) {
      for (let i = 0; i < 24; i++) {
        const a = Math.PI * i / 12;
        const eye = new T.Vector3(x + length * Math.sin(a), 21.7, z + length * Math.cos(a));
        for (const h of [.02, 1, 2.2]) {
          const to = new T.Vector3(x, 18 + h, z).sub(eye);
          ray.far = to.length();
          ray.set(eye, to.normalize());
          assert.equal(ray.intersectObject(hall).length, 0, 'blocked ' + [x, z, h, i]);
        }
      }
    }
    ray.far = Infinity;
  }
});

test('a failed stone load leaves only plain stone and independently resettable beacons', async t => {
  const root = new T.Group(), { group, light } = plainTemple(new T.BoxGeometry());
  root.add(group);
  const failure = new Error('shadow unavailable');
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async url => {
    if (url === './shadow.glb') throw failure;
    return files[url.slice(2, -4)];
  });
  const log = t.mock.method(console, 'error', () => {});
  let dropped = 0;
  const stream = stoneStream(root, group, () => dropped++);
  t.after(() => stream.dispose());
  stream.update({ level: 'summit' }, 100, null);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(log.mock.callCount() === 1 && log.mock.calls[0].arguments[1] === failure);
  assert.ok(dropped === 1 && group.visible && !root.getObjectByName('Summit stone'));
  assert.ok(group.getObjectByName('Summit sanctuary')?.visible);
  checkGap(root);
  const fires = group.children.filter(o => o.name === 'Summit beacon');
  assert.equal(fires.length, 8);
  assert.equal(group.children.length, 4 + 8 + 1);
  for (const [i, f] of fires.entries()) {
    const side = i % 2 ? 1 : -1;
    assert.ok(!f.isInstancedMesh && !f.receiveShadow && !f.castShadow && f.material.isMeshBasicMaterial);
    assert.ok(f.material.color.getHex() === 0xffbf49 && f.rotation.z === .3 * side);
    assert.deepEqual(f.position.toArray(), [side * 4.9, 1.62, [74, 56, 42, 28][Math.floor(i / 2)]]);
    assert.deepEqual(f.scale.toArray(), [.69, 1.24, .69]);
  }
  for (const [closest, lead, stations] of [[79, null, []], [78, null, [74]], [60, null, [74, 56]],
    [60, leadOf({ door: {} }), [74, 56, 42]], [31, null, [74, 56, 42, 28]], [Infinity, null, []]]) {
    light(closest, lead, 16);
    assert.deepEqual(fires.filter(o => o.visible).map(o => o.position.z), stations.flatMap(z => [z, z]));
    for (const f of fires) {
      assert.equal(f.scale.y, f.position.z === lead ? 2.1 + .3 * Math.cos(2) : 1.24);
    }
  }
});
