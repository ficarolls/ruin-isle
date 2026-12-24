// The court's west wall where the breach will be, and the heap its blocks leave on the ledge. A phone pays for each
// draw far more than for its triangles: the wall's 16 blocks, which only ever move together, are one mesh; the heap's
// 9, which fly apart when the Watcher sweeps them, are one instanced mesh whose matrices the sweep moves.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BREACH, FLOOR, HEAP } from '../../../../../levels/isle/meadow/land.js';

/**
 * A wall of old blocks, 4 m high, that the Watcher throws down in the last part of his fight. It falls outwards over
 * the cliff, breaks and goes down into the sea in a cloud of dust, and behind it the cold dawn, the sea and the crag
 * stand in the gap.
 */
export function makeBreachWall(stoneMaterial, effects, rig) {
  const group = new THREE.Group(), pivot = new THREE.Group();
  const B = BREACH, parts = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
    const w = (B.z1 - B.z0) / 4, h = 1.05;
    // It turns about its outer foot, on the cliff's side: the blocks stand 1.3 m in from the pivot.
    p.set(Math.sin(row * 7 + i) * .12 + 1.3, row * h + h / 2, B.z0 - (B.z0 + B.z1) / 2 + w * (i + .5) + (row % 2 ? w * .25 : 0) % w);
    q.setFromEuler(new THREE.Euler(0, Math.sin(row * 3.1 + i * 1.7) * .04, 0));
    parts.push(new THREE.BoxGeometry(2.6, h * .96, w * .94).applyMatrix4(m.compose(p, q, one)));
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
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stoneMaterial, blocks.length);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;                   // the blocks fly far over the cliff; there are only nine
  group.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), hidden = new THREE.Vector3();
  const show = () => {
    blocks.forEach((b, i) => mesh.setMatrixAt(i, m.compose(b.at, q.setFromEuler(b.turn), b.gone ? hidden : b.size)));
    mesh.instanceMatrix.needsUpdate = true;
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
    reset(run) { swept = null; home(); group.visible = run.gates?.heap === 'shut'; },
    sweep() {
      if (swept !== null) return;
      swept = 0;
      // Out over the cliff: west and down to the sea, each a little its own way.
      blocks.forEach((b, i) => { b.v = { x: -9 - (i % 3) * 2.2, y: 3 + (i % 4), z: Math.sin(i * 2.3) * 2.4, spin: 2 + i % 3 }; });
    },
    update(run, dt, fallen) {
      if (swept === null) {
        // Shut by the rules as the wall falls: the blocks are down by the time its dust stands on the ledge.
        group.visible = run.gates?.heap === 'shut' && (fallen === null || fallen > .9);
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
      group.visible = swept < 3;
    }
  };
}
