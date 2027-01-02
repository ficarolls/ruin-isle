import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, PerspectiveCamera,
  Raycaster, ShaderLib, Vector2, Vector3 } from 'three';
import { FIRE_PLACE } from '../src/levels/isle/hearth/village.js';
import { BOWL, parapet } from '../src/levels/isle/meadow/crag.js';
import { SPOTS } from '../src/levels/isle/meadow/land.js';
import { toon } from '../src/view/light.js';
import { makeBowl } from '../src/view/stages/isle/meadow/full/crag.js';
import { landing } from '../src/view/stages/summit/plain-landing.js';
import { creditAt, vista } from '../src/view/stages/summit/closing.js';

test('full meadow retains the original bowl and step buffers', t => {
  const stone = toon(), kit = { shared: { uTime: { value: 0 }, uNightGlow: { value: 1 } } };
  const { group } = makeBowl(stone, kit);
  const [step, bowl] = group.children;
  const profile = [[0, 0], [1.25, 0], [1.4, .35], [1.1, .6], [1.25, .75], [2.1, 1.25],
    [2.25, 1.5], [2, 1.55], [1.6, 1.25], [0, 1.15]].map(([r, y]) => new Vector2(r, y));
  const cup = new LatheGeometry(profile, 12), drum = new CylinderGeometry(2.9, 3.2, .5, 8).translate(0, -.2, 0);
  t.after(() => {
    for (const mesh of group.children) { mesh.geometry.dispose(); if (mesh.material !== stone) mesh.material.dispose(); }
    stone.dispose();
    cup.dispose();
    drum.dispose();
  });
  function same(a, b, label) {
    assert.ok(a.constructor === b.constructor &&
      Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength)), label);
  }
  for (const [mesh, original] of [[step, drum], [bowl, cup]]) {
    assert.ok(mesh.material === stone, 'shared carved stone');
    for (const key of ['position', 'normal', 'uv']) {
      same(mesh.geometry.attributes[key].array, original.attributes[key].array, key);
    }
    same(mesh.geometry.index.array, original.index.array, 'indices');
    const n = original.attributes.position.count, colours = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      colours.set(mesh === bowl && i % 10 >= 8 ? [.08, .15, .7, 1] : [1, .45, 0, 1], i * 4);
    }
    assert.equal(mesh.geometry.attributes.color.itemSize, 4);
    same(mesh.geometry.attributes.color.array, colours, 'stone and ash');
  }
});

test('one plain landing on the bowl floor, with the real holes in the parapet', () => {
  const home = new Group(), plain = new Mesh(new BoxGeometry(), toon({ key: 'isle-plain',
    vertexHead: 'attribute vec3 _tint;', vertex: 'transformed += _tint * 0.;' }));
  plain.name = 'plain-meadow';
  home.add(plain);
  const support = landing(home), mesh = plain.getObjectByName('Meadow landing');
  const run = { level: 'isle', part: 'hearth', lit: ['meadow'], tale: { over: false } };
  const seen = () => {
    let n = 0;
    home.traverseVisible(o => { if (o === mesh) n++; });
    return n;
  };
  assert.ok(!plain.material.polygonOffset && mesh.material.polygonOffset);
  assert.ok(plain.material !== mesh.material, 'independent depth state');
  assert.ok(mesh.material.onBeforeCompile === plain.material.onBeforeCompile, 'same toon hook');
  assert.equal(mesh.material.customProgramCacheKey(), plain.material.customProgramCacheKey());
  const shader = { ...ShaderLib.lambert, uniforms: {} };
  mesh.material.onBeforeCompile(shader);
  assert.ok(shader.vertexShader.includes('attribute vec3 _tint;'), 'plain tint attribute');
  assert.ok(shader.uniforms.uFlash === mesh.material.userData.uniforms.uFlash &&
    shader.uniforms.uFlash === plain.material.userData.uniforms.uFlash, 'live uniforms');
  support.frame(run, { step: 'epilogue' });
  assert.equal(seen(), 0);
  support.frame(run, { step: 'credits' });
  assert.equal(seen(), 1);
  home.updateMatrixWorld(true);
  function height({ x, z }) {
    const ray = new Raycaster(new Vector3(x, BOWL.y + 6, z), new Vector3(0, -1, 0));
    return ray.intersectObject(mesh, false)[0]?.point.y;
  }
  const at = SPOTS.top;
  assert.ok(Math.abs(height(at) - BOWL.y) < .00001, 'under the free spawn');
  assert.ok(height({ x: BOWL.x + .12, z: BOWL.z }) > BOWL.y + 1.55, 'column rooted in coals');
  mesh.geometry.computeBoundingBox();
  assert.ok(Math.abs(mesh.geometry.boundingBox.max.y - 2.185) < .00001, 'same ember height');
  assert.equal(mesh.geometry.groups.length, 0);
  assert.ok(!Array.isArray(mesh.material) && !mesh.children.length, 'one landing draw');
  for (const p of parapet()) assert.ok(Math.abs(height(p) - (BOWL.y + p.tall + .1)) < .00001, 'wall top');
  const jump = Math.atan2(-180 - BOWL.z, -BOWL.x);
  const gap = height({ x: BOWL.x + 4.5 * Math.cos(jump), z: BOWL.z + 4.5 * Math.sin(jump) });
  assert.ok(gap === undefined || gap <= BOWL.y + .00001, 'open jump toward the village');
  support.reset();
  Object.assign(run, { part: 'meadow', stepName: 'free', tale: { over: true } });
  support.frame(run, null);
  assert.equal(seen(), 1);
  // Same mesh after later(files). The show swap needs no extra frame.
  plain.geometry.dispose();
  plain.geometry = new BoxGeometry();
  assert.equal(seen(), 1);
  plain.visible = false;
  assert.equal(seen(), 0);
  support.frame(run, null);
  assert.equal(seen(), 0);
  plain.visible = true;
  support.frame({ ...run, part: 'forest' }, null);
  assert.equal(seen(), 0);
  support.frame(run, null);
  support.reset();
  assert.equal(seen(), 0);
  for (const o of [mesh, plain]) { o.geometry.dispose(); o.material.dispose(); }
});

for (const [w, h] of [[1280, 720], [320, 568], [360, 800], [390, 844], [412, 915]]) {
  test('village through card two, then the far beacon at ' + w, () => {
    const camera = new PerspectiveCamera(44, w / h, .1, 1400);
    const shot = { at: new Vector3(), to: new Vector3() };
    function frame(age, calm = false) {
      vista({ camera, shot }, age, calm);
      camera.position.copy(shot.at);
      camera.lookAt(shot.to);
      camera.fov = shot.lens;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
    }
    const point = (x, y, z) => new Vector3(x, y, z).project(camera);
    const previous = new Vector3(), orientation = camera.quaternion.clone();
    for (let t = 0; t < 600; t++) {
      frame(t);
      if (t > 0) assert.ok(previous.distanceTo(shot.at) < .56, 'continuous camera ' + t);
      if (t > 0) assert.ok(orientation.angleTo(camera.quaternion) < .01, 'turn under 0.58 degrees per tick at ' + t);
      previous.copy(shot.at);
      orientation.copy(camera.quaternion);
      if (t < 240) {
        const p = point(FIRE_PLACE.x, FIRE_PLACE.high, FIRE_PLACE.z);
        assert.ok(Math.abs(p.x) < .04 && p.y > -.4 && p.y < -.2 && Math.abs(p.z) < 1, 'square ' + t);
        const plume = point(-11.92, 12.59, -163.91); // 3 m above the bakery stack
        assert.ok(Math.abs(plume.x) < .94 && Math.abs(plume.y) < .95, 'bakery ' + t);
      }
      if (w < h && t >= 240 && t <= 360) {
        // The text can wrap all the way across the beam. Even the foot
        // of the beam must stay above the title box (top: 18%).
        const foot = point(BOWL.x, BOWL.y + 1.55, BOWL.z);
        assert.ok((1 - foot.y) / 2 < .18 - 6 / h, 'clear of type credits ' + t);
      }
      if (w < h && t > 360 && creditAt(t).opacity > 0) {
        // The upper part leans with perspective. Project the centre line
        // at both edges of the two remaining, shorter title blocks.
        const f = point(BOWL.x, BOWL.y + 1.55, BOWL.z);
        const tip = point(BOWL.x, BOWL.y + 311.55, BOWL.z);
        for (const y of [.18 * h, .18 * h + 80]) {
          const v = 1 - 2 * y / h;
          if (f.y > v) continue;
          const x = f.x + (tip.x - f.x) * (v - f.y) / (tip.y - f.y);
          assert.ok(x * w / 2 > 90 + 10, 'clear of remaining credits ' + t);
        }
      }
      if (t >= (w < h ? 444 : 402)) {
        const p = point(BOWL.x, BOWL.y + 1.55, BOWL.z);
        assert.ok(p.x > .55 && p.x < .79 && p.y > -.4 && p.y < 0 && Math.abs(p.z) < 1, 'column ' + t);
      }
    }
    frame(0, true);
    const still = [...shot.at.toArray(), ...shot.to.toArray()];
    frame(599, true);
    assert.deepEqual([...shot.at.toArray(), ...shot.to.toArray()], still);
  });
}
