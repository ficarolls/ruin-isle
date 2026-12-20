// The meadow's three secrets as they look: the rock nook of the thicket, the sea stones, the tower and their chests.
// The still stones of each secret are one baked mesh, culled off the screen; the three lids are one skinned mesh.
import * as THREE from 'three';
import { skinParts } from '../../batch.js';
import { stone } from '../../light.js';
import { SECRET_CHESTS, STONES, TOWER, TOWER_WAY, height, hole } from './land.js';
import { makeRandom } from './grass.js';

const ease = (value, goal, rate, dt) => value + (goal - value) * (1 - Math.exp(-rate * dt));
// pillar2's flat top is a square .92 as wide as its box, its capital's corners reach 1.3 times the box's half: drawn tops
// match the rules' squares when the box is this much larger, and a capital must stand this far inside what it may not cut.
const TOP = .92, CORNER = 1.3;
const box = new THREE.Box3(), size = new THREE.Vector3(), middle = new THREE.Vector3();

/** One part of ruins.glb with its box at `at`, half as large as `half`, turned by `turn` (radians about x, y, z, in `order`). */
function piece(take, name, material, group, holders, [x, y, z], [hx, hy, hz], [rx = 0, ry = 0, rz = 0, order = 'XYZ'] = []) {
  const mesh = take(name, material), holder = new THREE.Group();
  box.setFromBufferAttribute(mesh.geometry.attributes.position);
  box.getSize(size).multiply(mesh.scale).multiplyScalar(.5);
  box.getCenter(middle).multiply(mesh.scale);
  const k = new THREE.Vector3(hx / size.x, hy / size.y, hz / size.z);
  mesh.scale.multiply(k);
  mesh.rotation.set(0, 0, 0);
  mesh.position.copy(middle.multiply(k)).negate();
  holder.position.set(x, y, z);
  holder.rotation.set(rx, ry, rz, order);
  holder.add(mesh);
  group.add(holder);
  holders.push(holder);
  return mesh;
}

/** Stands the still stones of the secrets in `group` and returns them for the bake, one set a secret, with the chests' lids
 *  apart. Each set is its own baked mesh: off the screen it costs nothing in the world, and the sea stones cast no shadow.
 *  A phone pays for every triangle twice, in the world and the shadow: no hidden detail. */
export function placeSecrets(take, group) {
  const random = makeRandom(52711), rand = (a, b) => a + (b - a) * random();
  // One plain carve for all: the secrets' bakes share one stone program.
  const plain = { value: 0 }, rock = stone({ moss: .8, carve: plain }), worn = stone({ moss: .45, tint: 0xe8ddd0, carve: plain });
  const still = { nook: [], stones: [], tower: [] }, holders = [];
  let set = still.nook;
  const add = (name, material, ...args) => set.push(piece(take, name, material, group, holders, ...args));

  // The nook: tall stones around its back, open to the east where the bushes fill its neck.
  const [nook, sea, top] = SECRET_CHESTS, room = nook.room;
  for (let i = 0; i < 7; i++) {
    const a = (-120 + i * 40) * Math.PI / 180, r = room.r + .85 + rand(0, .3), high = rand(1.6, 2.6);
    const x = room.x - Math.cos(a) * r, z = room.z + Math.sin(a) * r;
    add(i % 2 ? 'menhir1' : 'menhir0', rock, [x, nook.y + high - .9, z], [rand(.7, 1), high, rand(.6, .85)], [rand(-.12, .12), a + rand(-.3, .3), rand(-.1, .1)]);
  }
  for (const side of [-1, 1]) add('boulder0', rock, [room.x + 2.6, nook.y - .1, room.z + side * 1.9], [1.1, .8, .9], [0, side, 0]);

  // The sea stones: broken columns of an old way, their wide capitals flat on top, and the rock with its chest.
  set = still.stones;
  STONES.forEach((s, i) => {
    const last = i === STONES.length - 1, low = -3.4, half = (s.y - low) / 2;
    add('pillar2', worn, [s.x, low + half, s.z], [s.r / TOP, half, s.r / TOP]);   // the capital's square is the rules' top
    if (last) for (let k = 0; k < 3; k++) {
      const a = 2.2 + k * 1.5;
      add(k ? 'menhir1' : 'boulder1', rock, [s.x + Math.cos(a) * s.r * 1.05, .3, s.z + Math.sin(a) * s.r * 1.05], [1.3, 1.1, 1.1], [k * .4, a, 0]);
    }
  });

  // The tower: a core and a ring of column drums, a ledge that climbs once around it, a floor on top, a broken parapet.
  set = still.tower;
  const foot = Math.min(height(TOWER.x, TOWER.z), 0) - 1.5;
  // A phone pays for triangles in the world and the shadow: the hidden core is the plainest stone, the drums the lighter column.
  add('menhir1', worn, [TOWER.x, (foot + TOWER.y) / 2, TOWER.z], [2.2, (TOWER.y - foot) / 2, 2.2]);
  for (const tier of [0, 1]) for (let i = 0; i < 7; i++) {
    const a = (i + tier * .5) / 7 * Math.PI * 2, bottom = foot + tier * 6.9, high = tier ? TOWER.y - .5 - bottom - rand(0, .5) : 7;
    add('pillar0', worn, [TOWER.x + Math.cos(a) * 2.05, bottom + high / 2, TOWER.z + Math.sin(a) * 2.05],
      [1.05, high / 2, 1.05], [0, a * 3, 0]);
  }
  // The top: its flat square covers where you can stand, its corners stay inside the way's inner edge.
  const plate = (TOWER.ring - TOWER.half) / CORNER;
  add('pillar2', worn, [TOWER.x, TOWER.y - .4, TOWER.z], [plate, .4, plate], [0, .4, 0]);
  for (let i = 0; i < 6; i++) {
    const a = (130 + i * 52) * Math.PI / 180, high = rand(.35, .9);
    add('menhir1', worn, [TOWER.x + Math.cos(a) * 2.22, TOWER.y + high - .4, TOWER.z + Math.sin(a) * 2.22], [.17, high, .36], [rand(-.12, .12), -a, rand(-.08, .08)]);
  }
  // Each step of the ledge sticks out of the trunk's wall, with its top on the way, up to the last one under the top's edge.
  for (let i = 2; i < TOWER_WAY.length; i++) {
    const [ax, az, ay] = TOWER_WAY[i - 1], [bx, bz, by] = TOWER_WAY[i];
    // The last one reaches in under the top's edge: the way joins the top there and nowhere else.
    const last = i === TOWER_WAY.length - 1, a = Math.atan2((az + bz) / 2 - TOWER.z, (ax + bx) / 2 - TOWER.x);
    const r = last ? 3.3 : TOWER.ring - .25, length = Math.hypot(bx - ax, bz - az);
    // A column's capital: the one part whose top is flat and clean over its whole square (lighter parts are domed, hollow
    // or dark at their foot).
    add('pillar2', worn, [TOWER.x + Math.cos(a) * r, (ay + by) / 2 - .32, TOWER.z + Math.sin(a) * r], [last ? 1.3 : TOWER.half + .4, .32, last ? .9 : length * .5 + .2], [0, -a, 0]);
  }
  const [fx, fz, fy] = TOWER_WAY[0], [sx, sz, sy] = TOWER_WAY[1];
  // The first step starts where the way does, on the meadow's edge: the feet hear stone from there.
  add('pillar2', worn, [(fx + sx) / 2, (fy + sy) / 2 - .5, (fz + sz) / 2], [Math.hypot(sx - fx, sz - fz) * .5 + 1.2, .5, TOWER.half + .45], [0, Math.atan2(-(sz - fz), sx - fx), 0]);

  // The chests, as the small chest of the ruin: bases are still, lids hang on hinges.
  const carve = { value: .55 }, chestStone = stone({ carve, moss: .25, tint: 0xd9b28a });
  const lids = new THREE.Group(), turn = { thicket: Math.PI / 2, stones: -Math.PI / 2, tower: 0 }, hinges = {};
  for (const chest of SECRET_CHESTS) {
    const holder = new THREE.Group(), base = take('chest_base', chestStone), hinge = new THREE.Group(), lid = take('chest_lid', chestStone);
    holder.position.set(chest.x, chest.y, chest.z);
    holder.rotation.y = turn[chest.name];
    holder.add(base);
    group.add(holder);
    holders.push(holder);
    still[{ thicket: 'nook', stones: 'stones', tower: 'tower' }[chest.name]].push(base);
    const pivot = new THREE.Group();
    pivot.position.copy(holder.position);
    pivot.rotation.copy(holder.rotation);
    hinge.position.set(0, .60, -.40);
    hinge.add(lid);
    pivot.add(hinge);
    lids.add(pivot);
    hinges[chest.name] = hinge;
  }
  skinParts(lids, chestStone, 'secret-lids');
  // Lids cast no shadow, as the rock's chest base does not: one shadow draw fewer.
  Object.assign(lids.children.find(o => o.isSkinnedMesh), { name: 'Secret chest lids', castShadow: false });
  return { still, holders, lids, hinges };
}

/** The secrets' own moving part: the lids follow `found` and the offer in hand, and a fall into the sea splashes. */
export function makeSecrets({ effects }, { lids, hinges }) {
  const group = new THREE.Group(), open = Object.fromEntries(SECRET_CHESTS.map(({ name }) => [name, 0]));
  group.add(lids);
  let sinking = null;
  const goal = (run, name) => run.story.found.includes(name) || run.offerFrom === name ? 1 : 0;
  return {
    group,
    reset(run, fresh) {
      if (fresh) sinking = null;                    // a quality picture in between keeps a fall under way
      for (const { name } of SECRET_CHESTS) open[name] = goal(run, name);
    },
    event(e, run) {
      if (e.type === 'fell' && hole(e.x, e.z)) sinking = { x: e.x, z: e.z };
    },
    update(run, { dt, live }) {
      for (const { name } of SECRET_CHESTS) {
        open[name] = ease(open[name], goal(run, name), 6, dt);
        hinges[name].rotation.x = -open[name] * 1.95;
      }
      // Still shots, warm-ups and lab draws leave a fall under way and its splash alone.
      if (!live) return;
      // The water is the sea's own: it splashes as the falling hero fades into it (the hero's fade runs on ticks, not height).
      if (sinking && dt > 0 && run.hero.y < 1.5) {
        effects.event({ type: 'sea', x: sinking.x, z: sinking.z }, run);
        sinking = null;
      }
      if (run.hero.state !== 'fallen') sinking = null;
    }
  };
}
