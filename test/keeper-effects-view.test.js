// The effects of the Keeper's holds and finishers, without a browser: the thrown spears drawn where the rules fly
// them, a spear that stays a moment where it stuck, the wind's crescents for wind alone, the throw's hint, the lift of
// a launched foe and the shared particles a crowd blow leaves room in.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createRun, step } from '../src/sim.js';
import { makeEffects, SPEARS } from '../src/view/effects.js';
import { JUGGLE, juggleLift } from '../src/view/horde.js';
import { throwHintOn } from '../src/app/screens.js';

const camera = new THREE.PerspectiveCamera();
const frame = (run, dt = 1 / 60) => ({ mix: 1, hero: run.hero, dt, tall: 800, camera, real: dt, time: 0, tier: { index: 0 }, calm: false });
const fresh = () => {
  const effects = makeEffects();
  effects.place({ ground: () => 0 });
  return effects;
};
/** The horde with nobody awake to strike back, the hero free to throw. */
function quiet() {
  const run = createRun({ level: 'vigil', step: 'horde', seed: 7 });
  run.enemies.length = 0;
  return run;
}
const spearsOf = effects => effects.group.getObjectByName('Keeper spears');
const spearAt = (mesh, i) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(mesh.instanceMatrix.array, i * 16));

test('every spear the rules fly is drawn where it flies, its point leading, and none is left when they end', () => {
  for (const [held, count] of [[20, 1], [40, 3]]) {
    const run = quiet(), effects = fresh(), mesh = spearsOf(effects);
    run.hero.weapon = 'spear';
    let seen = 0, ended = false;
    for (let t = 0; t < 140; t++) {
      for (const e of step(run, { strike: t === 0, hold: t < held })) effects.event(e, run);
      effects.update(run, frame(run));
      const flying = run.projectiles.filter(p => p.kind === 'spear');
      if (!flying.length) { if (seen) ended = true; continue; }
      seen = Math.max(seen, flying.length);
      assert.equal(mesh.count, flying.length, `tick ${t}: one instance a spear`);
      for (let i = 0; i < flying.length; i++) {
        const p = flying[i], at = spearAt(mesh, i);
        // Drawn half a metre ahead of the rules' point, on its way.
        assert.ok(Math.hypot(at.x - p.x, at.y - p.y, at.z - p.z) < .6, `tick ${t}: spear ${i} is ${at.distanceTo(new THREE.Vector3(p.x, p.y, p.z)).toFixed(2)} m off`);
      }
    }
    assert.equal(seen, count, `a hold of ${held} ticks throws ${count}`);
    assert.ok(ended);
    effects.update(run, frame(run));
    assert.equal(mesh.count, 0, 'a spear that has ended is not drawn');
    assert.ok(count <= SPEARS);
  }
});

test('a spear that stuck in a big foe stays with it a moment, then goes to embers', () => {
  const run = quiet(), effects = fresh(), mesh = spearsOf(effects);
  // A spear in flight, seen for a frame; then the rules stop it in a foe.
  run.projectiles.push({ id: 900, kind: 'spear', move: 'throw', x: 0, y: 1.5, z: 4, fx: 0, fz: 1, slope: 0, left: 10 });
  effects.update(run, frame(run));
  assert.equal(mesh.count, 1);
  const foe = { id: 77, type: 'shadow', x: 0, z: 6, px: 0, pz: 6, state: 'move' };
  run.enemies.push(foe);
  run.projectiles.length = 0;
  effects.event({ type: 'hit', id: 77, enemyType: 'shadow', x: 0, z: 6, y: 1.5, move: 'throw', fx: 0, fz: 1, stuck: true }, run);
  effects.event({ type: 'spearBurst', x: 0, y: 1.5, z: 5, move: 'throw' }, run);
  effects.update(run, frame(run));
  assert.equal(mesh.count, 1, 'the stuck spear stays');
  // It moves with the foe.
  foe.x = foe.px = 2;
  effects.update(run, frame(run));
  assert.ok(Math.abs(spearAt(mesh, 0).x - 2) < .1, 'it goes where the foe goes');
  for (let i = 0; i < 70; i++) effects.update(run, frame(run));
  assert.equal(mesh.count, 0, 'gone within a second and a bit');
});

test('the wind card draws its crescents for the wind only: a spear is not a crescent', () => {
  const run = quiet(), effects = fresh();
  run.projectiles.push({ id: 901, kind: 'spear', move: 'throw', x: 0, y: 1.5, z: 4, fx: 0, fz: 1, slope: 0, left: 10 });
  effects.update(run, frame(run));
  const crescents = effects.group.children.filter(o => o.isMesh && o.material?.isMeshBasicMaterial && o.material.opacity === .7);
  assert.equal(crescents.length, 3);
  assert.ok(crescents.every(o => !o.visible));
  run.projectiles.push({ id: 902, kind: 'wind', x: 0, z: 2, fx: 0, fz: 1, left: 4 });
  effects.update(run, frame(run));
  assert.equal(crescents.filter(o => o.visible).length, 1);
});

test('the throw hint shows only while the script asks for it and the Keeper has the spear; the first throw ends it', () => {
  const run = quiet();
  assert.equal(throwHintOn(run), false);
  run.story.throwHint = true;
  assert.equal(throwHintOn(run), true);
  run.story.powers.spear = false;
  assert.equal(throwHintOn(run), false, 'no spear, no hint');
  run.story.powers.spear = true;
  run.hero.weapon = 'spear';
  for (let t = 0; t < 40; t++) step(run, { strike: t === 0, hold: t < 20 });
  assert.equal(throwHintOn(run), false, 'the throw has ended it');
  assert.equal(throwHintOn(createRun({ level: 'meadow', step: 'grass', seed: 2 })), false, 'the meadow has none');
  assert.equal(throwHintOn(null), false);
});

test('a launched foe rises to hang near the Keeper, each air blow bumps it, and it falls when the air chain ends', () => {
  const s = { lift: 0, fall: 0, until: 0 }, dt = 1 / 60;
  let tick = 0, lift = 0;
  for (; tick < 30; tick++) lift = juggleLift(s, 60, tick, false, dt);
  assert.ok(lift > JUGGLE.height * .9 && lift <= JUGGLE.height + 1e-9, `${lift.toFixed(2)} m after half a second`);
  const before = lift;
  lift = juggleLift(s, 100, tick++, false, dt);
  assert.ok(lift > before + .1, 'an air blow bumps it up');
  for (; tick < 100; tick++) lift = juggleLift(s, 100, tick, false, dt);
  assert.ok(lift <= JUGGLE.most);
  let landed = null;
  for (let i = 0; i < 60 && landed === null; i++, tick++) if (!juggleLift(s, 100, tick, false, dt)) landed = i;
  assert.ok(landed !== null && landed < 30, `back on the ground in ${landed} frames`);
  // A foe that dies in the air falls at once.
  const dying = { lift: 1.5, fall: 0, until: 200 };
  assert.ok(juggleLift(dying, 200, 10, true, dt) < 1.5);
});

test('a wheel through a whole crowd and a volley at once leave the shared particles room', () => {
  const run = quiet(), effects = fresh();
  for (let window = 0; window < 6; window++) {
    effects.event({ type: 'swing', move: 'wheel', weapon: 'sword', shape: 'circle', window, x: 0, z: 0, fx: 0, fz: 1, reach: 2.6 }, run);
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * 6.283;
      effects.event({ type: 'hit', id: i, enemyType: 'husk', x: Math.sin(a) * 2, z: Math.cos(a) * 2, move: 'wheel', fx: Math.sin(a), fz: Math.cos(a), killed: window === 5 }, run);
      effects.event({ type: 'flinch', id: i, thrown: window === 5 ? 30 : undefined }, run);
    }
    for (let i = 0; i < 12; i++) { effects.update(run, frame(run)); effects.finish(1 / 60); }
  }
  effects.event({ type: 'throw', move: 'volley', x: 0, y: 1.5, z: 0, fx: 0, fz: 1, count: 3 }, run);
  for (let i = 0; i < 3; i++) run.projectiles.push({ id: 950 + i, kind: 'spear', move: 'volley', x: i - 1, y: 1.5, z: 2, fx: 0, fz: 1, slope: 0, left: 20 });
  for (let i = 0; i < 10; i++) { effects.update(run, frame(run)); effects.finish(1 / 60); }
  const used = effects.bits.all.length;
  assert.ok(used > 0 && used <= 420 * .8, `${used} of 420 particles`);
});
