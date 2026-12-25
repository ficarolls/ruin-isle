// The court's west wall where the breach will be, and the heap its blocks leave on the ledge. A phone pays for each
// draw far more than for its triangles: the wall's 16 blocks, which only ever move together, are one mesh; the heap's
// 9, which fly apart when the Watcher sweeps them, are one instanced mesh whose matrices the sweep moves.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BREACH, FLOOR, HEAP } from '../../../../../levels/isle/meadow/land.js';

/**
 * One of the court's own blocks: its edges worn round (a chamfer of 7 cm), and the stone material's look in its vertex
 * colours: r the light that reaches it (1 open, less in a crack), g warm against cold grey, b nothing carved.
 */
function block(w, h, d, warm, light = .96) {
  const g = new RoundedBoxGeometry(w, h, d, 1, .07);
  const n = g.attributes.position.count, color = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) color.set([light, warm, 0, 1], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(color, 4));
  return g;
}

/** A crack on a block's face that looks to +x: a thin zigzag strip, dark (little light reaches into it). */
function crack(x, y, z, tall, seed) {
  const pos = [], steps = 5;
  let at = [x, y, z];
  for (let i = 0; i < steps; i++) {
    const next = [x, y - tall * (i + 1) / steps, z + Math.sin(seed * 3.7 + i * 2.1) * .16];
    const w = .022 * (1 - i / steps * .6);
    // Two triangles a hair in front of the face, so the block's own face never covers them.
    // Wound to face +x, the court's side (the stone material draws front faces only).
    pos.push(at[0], at[1], at[2] - w, at[0], at[1], at[2] + w, next[0], next[1], next[2] - w,
      at[0], at[1], at[2] + w, next[0], next[1], next[2] + w, next[0], next[1], next[2] - w);
    at = next;
  }
  const g = new THREE.BufferGeometry(), n = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1, 0, 0]).flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(n * 2).fill(0), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [.08, .4, 0, 1]).flat(), 4));
  return g;
}

/**
 * A wall of old blocks, 4 m high, that the Watcher throws down in the last part of his fight. It falls outwards over
 * the cliff, breaks and goes down into the sea in a cloud of dust, and behind it the cold dawn, the sea and the crag
 * stand in the gap.
 */
export function makeBreachWall(stoneMaterial, effects, rig) {
  const group = new THREE.Group(), pivot = new THREE.Group();
  const B = BREACH, parts = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  // Laid as the court's own walls are: seven courses of long blocks, each course's joints over the middle of the
  // blocks below (a half block at each end of every other course), the whole 4.2 m high.
  const span = B.z1 - B.z0, rows = 7, h = 4.2 / rows, long = span / 3;
  let n = 0;
  for (let row = 0; row < rows; row++) {
    const widths = row % 2 ? [long / 2, long, long, long / 2] : [long, long, long];
    let along = 0;
    widths.forEach((w, i) => {
      p.set(Math.sin(row * 7 + i) * .06 + 1.3, row * h + h / 2, -span / 2 + along + w / 2);
      along += w;
      q.setFromEuler(new THREE.Euler(0, Math.sin(row * 3.1 + i * 1.7) * .03, 0));
      // Each its own warmth and the light a little less in the lower courses, as on the court's walls.
      const warm = .35 + .4 * (Math.sin(row * 12.9 + i * 78.2) * .5 + .5);
      parts.push(block(2.6, h * .94, w - .06, warm, .86 + .1 * (row / rows) + .04 * Math.sin(n * 2.9)).applyMatrix4(m.compose(p, q, one)));
      // A few cracks on the court side tell that it will fall: down through three blocks of the lower courses.
      if ((row === 1 && i === 1) || (row === 2 && i === 1) || (row === 3 && i === 2)) {
        // In the block's own frame: its court face is at +1.3 (it falls the other way, over the cliff).
        parts.push(crack(1.3 + .012, h * .45, (i % 2 ? .25 : -.3) * w / long, h * .9, row * 4 + i).applyMatrix4(m.compose(p, q, one)));
      }
      n++;
    });
  }
  const blocks = new THREE.Mesh(mergeGeometries(parts), stoneMaterial);
  for (const g of parts) g.dispose();
  blocks.castShadow = blocks.receiveShadow = true;
  pivot.add(blocks);
  pivot.position.set(-1.3, 0, 0);
  group.add(pivot);
  group.position.set((B.x0 + B.x1) / 2 - .2, 1.6, (B.z0 + B.z1) / 2);
  const heap = makeHeap(stoneMaterial), root = new THREE.Group();
  group.name = 'breach-wall';
  heap.group.name = 'heap';
  root.add(group, heap.group);
  let fallen = null;
  return {
    group: root,
    reset(run) {
      fallen = null;
      const open = run.gates?.breach === 'open';
      group.visible = !open;
      pivot.rotation.z = 0; pivot.position.y = 0;
      heap.reset(run);
    },
    event(e) {
      if (e.type === 'heapSwept') {
        heap.sweep();
        rig?.shake?.(.6);
        effects.dust(e.x, 1.8, e.z, 30, 3.4, 1.2);
        effects.stones(e.x, 2.4, e.z, 16);
        return;
      }
      if (e.type !== 'wallFalls' || fallen !== null) return;
      fallen = 0;
      rig?.shake?.(.9);
      const x = group.position.x, z = group.position.z;
      effects.dust(x, 1.6, z, 34, 3.6, 1.1);
      effects.stones(x - 1, 3.5, z, 22);
    },
    update(run, { dt }) {
      heap.update(run, dt || 0, fallen);
      if (fallen === null) {
        group.visible = run.gates?.breach !== 'open';
        return;
      }
      fallen += dt || 0;
      // Over a second it tips out over the cliff, then drops to the sea and is gone.
      const tip = Math.min(1, fallen / 1.1), drop = Math.max(0, fallen - 1.1);
      pivot.rotation.z = tip * tip * 1.5;
      pivot.position.y = -drop * drop * 14;
      if (fallen > .9 && fallen - (dt || 0) <= .9) effects.dust(group.position.x - 2.4, 1.2, group.position.z, 26, 4.4, 1.3);
      group.visible = fallen < 3;
    }
  };
}

/**
 * What the wall leaves when it falls: low broken stones along both sides of the gap, from the court's floor through the
 * breach, a line the eye follows out of it. Under a quarter metre, off the middle: never in the way. Only on the court's
 * own paved floor: the ledge beyond is drawn narrower than its rules (stones there hung over the sea). `y`: the foot.
 */
export function rubbleLay() {
  const B = BREACH, side = [B.z0 + .32, B.z1 - .32];
  return [[-9.4, 0, .6, .22, .5, .4], [-10.6, 1, .75, .2, .55, -.3], [-11.8, 0, .55, .24, .45, .7], [-12.9, 1, .7, .18, .5, .2],
    [-13.9, 0, .5, .2, .4, .9], [-14.3, 1, .45, .16, .4, -.4]]
    .map(([x, s, w, h, d, turn]) => ({ x, y: FLOOR, z: side[s] + Math.sin(x * 3.1) * .1, w, h, d, turn }));
}

/**
 * The wall's great blocks heaped on the ledge before the breach (levels/isle/meadow/land.js HEAP): they come down in
 * the wall's dust and shut the way up; the awake Watcher's arm throws them out over the cliff into the sea.
 */
function makeHeap(stoneMaterial) {
  const group = new THREE.Group();
  const cx = (HEAP.x0 + HEAP.x1) / 2, cz = (HEAP.z0 + HEAP.z1) / 2;
  // Fixed places, a slope of blocks leaning on one another: lowest on the sea side, highest by the breach.
  const LAY = [
    [-.75, 0, -1.25, 1.5, 1, .95, .3], [-.7, 0, .05, 1.4, 1, 1.15, -.2], [-.65, 0, 1.3, 1.5, .95, .9, .5],
    [.6, 0, -1.15, 1.6, 1.05, 1, -.1], [.65, 0, .25, 1.5, 1, 1.2, .25], [.55, 0, 1.4, 1.4, 1, .9, -.4],
    [-.15, .95, -.6, 1.6, 1, 1, .15], [.1, .95, .8, 1.5, 1, 1.1, -.3], [.55, 1.9, .1, 1.4, .9, 1.3, .6]
  ];
  // Thrown down, not laid: each sunk a little into the ledge and tipped its own way on the ones under it.
  const blocks = LAY.map(([x, y, z, w, h, d, turn]) => ({
    size: new THREE.Vector3(w, h, d),
    home: { x: cx + x, y: FLOOR + y + h / 2 - (y ? .14 : .22), z: cz + z, turn, tilt: Math.sin(turn * 9 + x) * .32, roll: Math.cos(turn * 7 + z) * .26 },
    at: new THREE.Vector3(), turn: new THREE.Euler(), v: null, gone: false
  }));
  // What the wall leaves when it falls (rubbleLay).
  const rubble = rubbleLay().map(({ x, y, z, w, h, d, turn }) => ({
    size: new THREE.Vector3(w, h, d), rubble: true, at: new THREE.Vector3(x, y + h / 2 - .05, z),
    turn: new THREE.Euler(Math.sin(turn * 5) * .12, turn, Math.cos(turn * 4) * .1), v: null, gone: false
  }));
  // The breach's floor: the old court was paved only to the inner face of its ring, so under the wall and at its
  // west fringe nothing was drawn (check.py ground). Slabs of the court's stone, their tops 2 cm under the court's
  // own paving, so they show only where it is missing.
  const paving = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    const x = -14.2 + i, z = -24.1 + j, w = .96 - .05 * Math.abs(Math.sin(i * 3.7 + j)), d = .96 - .05 * Math.abs(Math.cos(i + j * 2.3));
    paving.push({ size: new THREE.Vector3(w, .16, d), at: new THREE.Vector3(x, FLOOR + .02 - .08 - .02 * Math.abs(Math.sin(i * 5.1 + j * 1.7)), z),
      turn: new THREE.Euler(0, Math.sin(i * 2.1 + j) * .04, 0), v: null, gone: false });
  }
  const mesh = new THREE.InstancedMesh(block(1, 1, 1, .55), stoneMaterial, blocks.length + rubble.length + paving.length);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;                   // the blocks fly far over the cliff; there are only nine
  group.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), hidden = new THREE.Vector3();
  const show = () => {
    [...blocks, ...rubble, ...paving].forEach((b, i) => mesh.setMatrixAt(i, m.compose(b.at, q.setFromEuler(b.turn), b.gone ? hidden : b.size)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = mesh.boundingBox = null;   // made again from the moved blocks when something asks
  };
  const home = () => {
    for (const b of blocks) {
      const h = b.home;
      b.at.set(h.x, h.y, h.z);
      b.turn.set(h.tilt, h.turn, h.roll);
      b.gone = false;
      b.v = null;
    }
    show();
  };
  home();
  let swept = null;
  return {
    group,
    // One draw for the paving, the heap and the rubble: the paving always; the rubble once the breach is open; the
    // heap's blocks only while it is shut.
    reset(run) {
      swept = null;
      home();
      for (const b of blocks) b.gone = run.gates?.heap !== 'shut';
      for (const r of rubble) r.gone = run.gates?.breach !== 'open';
      show();
    },
    sweep() {
      if (swept !== null) return;
      swept = 0;
      // Out over the cliff: west and down to the sea, each a little its own way.
      blocks.forEach((b, i) => { b.v = { x: -9 - (i % 3) * 2.2, y: 3 + (i % 4), z: Math.sin(i * 2.3) * 2.4, spin: 2 + i % 3 }; });
    },
    update(run, dt, fallen) {
      // Paving and rubble are small things: from 45 m off they are not drawn (one draw less on the meadow's walks).
      group.visible = swept !== null || Math.hypot(run.hero.x - (BREACH.x0 + BREACH.x1) / 2, run.hero.z - (BREACH.z0 + BREACH.z1) / 2) < 45;
      if (swept === null) {
        // Shut by the rules as the wall falls: the blocks are down by the time its dust stands on the ledge.
        const down = fallen === null || fallen > .9, heaped = run.gates?.heap === 'shut' && down, open = run.gates?.breach === 'open' && down;
        if (blocks[0].gone === heaped || rubble[0].gone === open) {
          for (const b of blocks) b.gone = !heaped;
          for (const r of rubble) r.gone = !open;
          show();
        }
        return;
      }
      swept += dt;
      for (const b of blocks) {
        const v = b.v;
        v.y -= 22 * dt;
        b.at.x += v.x * dt; b.at.y += v.y * dt; b.at.z += v.z * dt;
        b.turn.z += v.spin * dt;
        b.gone = b.at.y <= -12;
      }
      show();
      // The blocks are in the sea after 3 s; the rubble stays.
      if (swept >= 3) swept = null;
    }
  };
}
