// The Keeper on screen, without a browser: the weapon in his hand for each blow record, his clips bent so that contact
// falls on the rule's active ticks, the cape that can be taken off, and the fire of hair and arms that follows his powers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { POWERS, record } from '../src/arsenal.js';
import { createRun, step } from '../src/sim.js';
import { blowPhase, capeOn, clipOf, glowOf, weaponOf, BLOW_CLIPS, WEAPON_NODES } from '../src/view/arms.js';
import { makeHero } from '../src/view/hero.js';

/** A model file without its pictures: Node has nothing to decode them with. */
async function load(name) {
  const file = await readFile(new URL(`../public/${name}.glb`, import.meta.url)), size = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + size));
  delete gltf.images; delete gltf.textures; delete gltf.samplers;
  gltf.materials = gltf.materials?.map(({ name: n, pbrMetallicRoughness, emissiveFactor }) => ({ name: n, emissiveFactor,
    pbrMetallicRoughness: { baseColorFactor: pbrMetallicRoughness?.baseColorFactor } }));
  let text = JSON.stringify(gltf);
  text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const json = Buffer.from(text), rest = file.subarray(20 + size), head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + json.length + rest.length, 8);
  head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4E4F534A, 16);
  const all = Buffer.concat([head, json, rest]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '');
}

const keeperFile = await load('keeper'), table = keeperFile.scene.userData.keeper;
const effects = { puffs: 0, puff() { this.puffs++; }, sparks() {}, gather() {}, kindle() {} };
const keeper = await makeHero(keeperFile, null, () => 0, async () => {}, effects);
const run = createRun({ seed: 7, level: 'vigil', step: 'horde' });
const look = (dt = 1 / 60) => keeper.update(run, run.hero.x, run.hero.y, run.hero.z, dt, dt, 1);
const shown = () => Object.fromEntries(Object.values(WEAPON_NODES).filter(Boolean).map(n => [n, keeperFile.scene.getObjectByName(n).visible]));

test('the stage of the vigil gives the Keeper his own size: 2.2 m, a third taller than the apprentice', () => {
  assert.equal(keeper.height, table.height);
  assert.ok(keeper.height >= 1.65 * 4 / 3);
});

test('the weapon in hand is the one of the blow record, the sword otherwise', () => {
  for (const name of Object.keys(BLOW_CLIPS)) {
    assert.ok(table.blows[BLOW_CLIPS[name]], `${name}: the model has its own clip ${BLOW_CLIPS[name]}`);
    const move = record(run, name);
    assert.equal(weaponOf({ state: 'strike', move }), move.weapon, name);
    assert.ok(move.weapon === 'dawn' || WEAPON_NODES[move.weapon], `${name}: ${move.weapon} has a model`);
    assert.equal(table.blows[BLOW_CLIPS[name]].weapon, WEAPON_NODES[move.weapon], `${name}: the model holds the same weapon`);
  }
  assert.equal(weaponOf({ state: 'move', move: record(run, 'smash') }), 'sword');
  assert.equal(weaponOf({ state: 'strike' }), 'sword');           // the apprentice's old strikes have no record
});

test('the clip of each blow is bent so that its contact is exactly the active ticks of the rules', () => {
  for (const name of Object.keys(BLOW_CLIPS)) {
    const move = record(run, name), [windup, active, recovery] = move.times, b = table.blows[BLOW_CLIPS[name]];
    const at = f => blowPhase(table.blows, move, f, move.motion === 'plunge' ? f < windup : undefined);
    assert.equal(at(windup).clip, BLOW_CLIPS[name]);
    assert.ok(Math.abs(at(windup).at - b.hit) < 1e-9, `${name}: contact begins at the first active tick`);
    assert.ok(Math.abs(at(windup + active - 1e-9).at - b.done) < 1e-6, `${name}: contact ends with the last active tick`);
    assert.ok(Math.abs(at(windup + active + recovery).at - b.end) < 1e-9, `${name}: the recovery ends at the table's end`);
    for (let f = 0; f < windup; f += .5) if (move.motion !== 'plunge') assert.ok(at(f).at < b.hit, `${name}: no contact pose in the wind-up`);
    let last = -1;
    for (let f = 0; f <= windup + active + recovery; f += .25) {
      const { clip, at: k } = at(f);
      if (clip !== BLOW_CLIPS[name]) continue;
      assert.ok(k >= last - 1e-9, `${name}: the clip never runs back (${f})`);
      last = k;
    }
  }
  // The fall: the rise holds while he hangs, the landing plays from the ground.
  const plunge = record(run, 'plunge');
  assert.equal(blowPhase(table.blows, plunge, 40, true).clip, 'PlungeRise');
  assert.equal(blowPhase(table.blows, plunge, 40, true).at, table.blows.PlungeRise.end);
});

test('in play the hand holds the weapon the player picks: a switch brings it in, its blows use it, and it stays', () => {
  look(0);
  assert.equal(keeper.weapon, 'sword');
  assert.deepEqual(shown(), { KeeperSword: true, KeeperSpear: false, KeeperHammer: false });
  const seen = new Set();
  for (const weapon of ['sword', 'spear', 'hammer', 'sword']) {
    step(run, { weapon });
    for (let i = 0; i < 90; i++) {
      step(run, { strike: i % 6 === 0 && i < 60 });
      look();
      const h = run.hero;
      if (h.state === 'strike' && h.move) {
        seen.add(h.move.name);
        assert.equal(keeper.weapon, h.move.weapon, h.move.name);
        assert.deepEqual(Object.entries(shown()).filter(([, on]) => on).map(([n]) => n), [WEAPON_NODES[h.move.weapon]], h.move.name);
      }
    }
    // Standing again, the weapon he picked is still in hand.
    assert.equal(keeper.weapon, weapon);
    assert.deepEqual(Object.entries(shown()).filter(([, on]) => on).map(([n]) => n), [WEAPON_NODES[weapon]]);
  }
  for (const name of ['slash', 'backslash', 'thrust', 'smash']) assert.ok(seen.has(name), `${name} came`);
  assert.ok(effects.puffs > 0, 'a weapon that left the hand left embers');
});


test('the cape comes off when the story takes it, and on again', () => {
  const cape = keeperFile.scene.getObjectByName('Cape');
  assert.ok(cape.isSkinnedMesh, 'the cape is its own mesh, not joined into the body');
  assert.equal(capeOn({}), true);
  assert.equal(capeOn({ cape: false }), false);
  run.story.cape = false;
  look();
  assert.equal(cape.visible, false);
  delete run.story.cape;
  look();
  assert.equal(cape.visible, true);
});

test('each power taken dims hair and arms; with all four gone they are dark and the sword is steel', () => {
  let last = 2;
  const powers = Object.fromEntries(POWERS.map(name => [name, true]));
  for (const name of [null, ...POWERS]) {
    if (name) powers[name] = false;
    const g = glowOf(powers);
    assert.ok(g.hair < last - .2, `${name ?? 'none'} taken: the hair burns visibly lower`);
    last = g.hair;
    assert.equal(g.arms, g.hair);
    assert.equal(g.steel, powers.fire === false);
  }
  assert.deepEqual(glowOf(powers), { hair: 0, arms: 0, steel: true });
  // On the body it eases there in a moment.
  const spent = createRun({ seed: 7, level: 'vigil', step: 'fall' });
  for (let i = 0; i < 120; i++) keeper.update(spent, 0, 0, 0, 1 / 60, 1 / 60, 1);
  const g = keeper.glow;
  assert.ok(g.hair < .01 && g.arms < .01 && g.steel, JSON.stringify(g));
});

test('the hammer chain reads right, round, left, and the Earth Breaker has its own body', () => {
  const smash = record(run, 'smash', 0, 'hammer'), third = record(run, 'smash', 2, 'hammer');
  assert.equal(clipOf(smash), 'Smash');
  assert.equal(clipOf(third), 'SmashLeft');
  assert.equal(clipOf({ ...third, heavy: true, finisher: true }), 'Breaker');
  assert.equal(clipOf({ ...smash, opens: true }), 'Smash', 'a run or roll smash opens with the plain one');
  for (const clip of ['SmashLeft', 'Breaker']) {
    assert.ok(table.blows[clip], `${clip} is in the model`);
    assert.equal(table.blows[clip].weapon, 'KeeperHammer');
    // The rules' times stay the smash's: contact at the same share of the clip.
    assert.equal(table.blows[clip].hit, table.blows.Smash.hit);
  }
});
