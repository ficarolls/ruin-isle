import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { slabs, rails } from '../../../levels/summit/index.js';
import { kitGeometry } from '../vigil/bridge.js';
import { createStream } from '../isle/stream.js';
import { cast } from './cast.js';
import { shoulders } from './landscape.js';

// Upright beacons belong off the narrow bridge, never on the King's floor.
export const bridgeBeacons = [74, 56, 42, 28];
export function leadOf(assists) {
  if (assists?.watcher) return 12;
  return assists?.door || assists?.latch ? 42 : null;
}

// One inlay per end of the square, shared across the change of scenery.
// The two arms reach in from the old bowls to mark the way even in portrait.
export function squareFires(parent) {
  const wings = [-1, 1].map(side => {
    const points = [[11.78, 0], [11, .67], [10.22, .08], [3.55, .17], [2.4, 1.06],
      [2.58, -.51], [3.55, -.13], [10.22, -.08], [11, -.67]];
    return new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(side * x, y)));
  });
  const inlay = new THREE.ShapeGeometry(wings).rotateX(-Math.PI / 2);
  const lights = [12, -12].map(z => {
    const mark = new THREE.Mesh(inlay, new THREE.MeshBasicMaterial());
    mark.name = 'Summit inlay ' + z;
    // Clear the slab's 2.5 cm surface variation without a raised rim.
    mark.position.set(0, .035, z);
    parent.add(mark);
    return mark;
  });
  return (closest, lead, hidden = false) => {
    for (const mark of lights) {
      mark.visible = !hidden;
      const z = mark.position.z;
      mark.material.color.setHex(z === lead ? 0xffe68a : closest < z + 5 ? 0xffb54a : 0x554969);
    }
  };
}

// Same masonry as the prologue, laid on the present square and 36 risers.
// Its round floor, its old stair and the fallen metres never cover this path.
function masonry(vigil, guardian) {
  const group = new THREE.Group();
  group.name = 'Summit stone';
  const stone = new THREE.MeshStandardMaterial({ roughness: .94 });
  const part = name => kitGeometry(vigil.scene.getObjectByName(name));
  const tile = part('k_slab0'), lamp = part('k_lantern'), temple = part('temple');
  lamp.computeBoundingBox();
  lamp.translate(0, -lamp.boundingBox.min.y, 0);
  // The kit stores a stone tint and a window mask, not RGB. Use them to
  // separate the caps, recesses and archways even before lighting the road.
  const carved = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94 });
  const tint = new THREE.Color();
  for (const geometry of [lamp, temple]) {
    const { color } = geometry.attributes;
    const low = new THREE.Color(geometry === lamp ? 0x685365 : 0x645979);
    const high = new THREE.Color(geometry === lamp ? 0xd9bc96 : 0xb2a4ba);
    const window = new THREE.Color(0xffce82);
    for (let i = 0; i < color.count; i++) {
      tint.copy(low).lerp(high, color.getY(i)).multiplyScalar(color.getX(i)).lerp(window, color.getZ(i));
      color.setXYZW(i, tint.r, tint.g, tint.b, 1);
    }
  }
  const statue = kitGeometry(guardian.scene.getObjectByName('statue_far'));
  const bowl = guardian.scene.getObjectByName('bowl').position;
  const box = new THREE.BoxGeometry(), rock = new THREE.IcosahedronGeometry(1, 1);
  const batches = new Map(), pose = new THREE.Object3D(), fires = [];
  function put(shape, color, x, y, z, w = 1, h = 1, d = 1, yaw = 0) {
    if (!batches.has(shape)) batches.set(shape, []);
    pose.position.set(x, y, z);
    pose.rotation.y = yaw;
    pose.scale.set(w, h, d);
    pose.updateMatrix();
    batches.get(shape).push([pose.matrix.clone(), new THREE.Color(color)]);
  }
  for (const { x, w, z0, z1, y } of slabs) {
    const camp = z0 >= 82;
    put(box, camp ? 0x607346 : 0x484468, x, y - 1 - (camp ? 0 : .21), (z0 + z1) / 2, w, 2, z1 - z0);
    if (camp) continue;
    const count = Math.ceil(w / 1.63);
    for (let z = z0; z < z1; z++) for (let i = 0; i < count; i++) {
      put(tile, (z + i) % 3 ? 0xb7a59e : 0xa7979c, x + w * ((i + .5) / count - .5), y, z + .5,
        w / (count * 1.62), 1, .997);
    }
  }
  for (const r of rails) {
    put(box, 0x79738d, r.x, .39, r.z, r.hx * 2, .78, r.hz * 2);
    put(box, 0xaaa0a2, r.x, .89, r.z, r.hx * 2, .22, r.hz * 2);
  }
  put(temple, 0xffffff, 0, 0, -3.3);
  put(rock, 0x494365, 0, -16, -70, 29, 33, 19);
  put(box, 0xffca68, 0, 21.7, -66.17, 4.8, 7.4, .24);
  for (const side of [-1, 1]) {
    // Silhouette of the mountain below the two outer towers. Leave the
    // opening and the whole top landing clear.
    for (const [x, y, z, w, h] of [[10, 11, -79, 9, 24], [18, 8, -74, 7, 20], [24, 1, -71, 6, 21]]) {
      put(rock, 0x5b536f, side * x, y, z, w, h, 7, side * .28);
    }
    // The dais and the long stair need bearing rock even when seen side-on.
    put(rock, 0x47405e, side * 4, -17, 0, 11, 16.8, 17);
    for (let i = 0; i < 6; i++) {
      put(rock, 0x59506a, side * 2, 3 * i - 14, -18 - i * 6, 4, 14.3, 5.8);
    }
    for (const z of [56, 42, 28, -29, -46]) {
      const x = side * (z > 0 ? 11 : 13), y = z > 0 ? 0 : (-z - 15) / 2;
      put(statue, 0x8f86a1, x, y, z, 1, 1, 1, -side * Math.PI / 2);
      put(rock, 0x494365, x, y - 13, z, 5.3, 13.4, 5.8);
      put(box, 0x756d87, x, y - .56, z, 6.1, 1.12, 6.3);
      fires.push({ x: x - side * bowl.z, y: y + bowl.y, z: z + side * bowl.x, station: z });
    }
    // Each lamp stands on a rail, never over a gap or on the square.
    for (const r of rails) if (Math.sign(r.x) === side) {
      for (let z = r.z - r.hz + 2; z < r.z + r.hz - 1; z += 3) {
        put(box, 0x938091, r.x + side * .1, .61, z, .52, .78, .66);
        put(lamp, 0xffffff, r.x + side * .1, 1, z, .52, .49, .52);
      }
    }
    const x = side * 4.9;
    put(rock, 0x655776, x, -5.3, 74, 1.5, 5.7, 1.65);
    put(box, 0x796c83, x, -.12, 74, 1.52, 1.54, 1.68);
    put(lamp, 0xffffff, x, .65, 74);
    fires.push({ x, y: 2.09, z: 74 });
  }
  for (const [geometry, entries] of batches) {
    const batch = new THREE.InstancedMesh(geometry, geometry === lamp || geometry === temple ? carved : stone, entries.length);
    entries.forEach(([matrix, color], index) => {
      batch.setMatrixAt(index, matrix);
      batch.setColorAt(index, color);
    });
    batch.receiveShadow = true;
    group.add(batch);
  }
  const fire = new THREE.InstancedMesh(new THREE.ConeGeometry(.48, 1.15, 8),
    new THREE.MeshBasicMaterial({ color: 0xffbf49 }), fires.length);
  fire.frustumCulled = false;
  group.add(fire);
  const ridge = new THREE.Group();
  ridge.name = 'Summit ridge';
  // The same sanctuary seen from the far side of the stair at dawn.
  const shrine = new THREE.Mesh(temple, carved);
  shrine.rotation.y = .53;
  shrine.scale.setScalar(.38);
  // In the vigil kit the door is at (0, 18, -64.8), not at the origin.
  shrine.position.set(-23.8, 3.1, -40)
    .sub(new THREE.Vector3(0, 18, -64.8).multiplyScalar(.38).applyQuaternion(shrine.quaternion));
  ridge.add(shrine);
  for (const [x, z, y] of shoulders) {
    const guardian = new THREE.Mesh(statue, stone);
    guardian.position.set(x, y, z);
    guardian.rotation.y = 1.18;
    guardian.scale.setScalar(.78);
    ridge.add(guardian);
  }
  return { group, ridge, light(closest, lead, giving) {
    let n = 0;
    for (const { x, y, z, station = z } of fires) if (closest < station + 5 || lead === station) {
      if (giving && station === -46) continue;
      const scale = station === lead ? 1.85 : 1;
      fire.setMatrixAt(n++, pose.matrix.makeScale(1, scale, 1).setPosition(x, y + .5 * scale, z));
    }
    fire.count = n;
    fire.instanceMatrix.needsUpdate = true;
  } };
}

// The three existing prologue files are optional on the road to the summit.
// A late or failed fetch leaves the plain walk and every input intact.
export function stoneStream(parent, plain, roof, disposeModel) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let shown = null, gone = false;
  const stream = createStream({
    settle: 0,
    async load() {
      const vigil = await loader.loadAsync('./vigil.glb');
      const guardian = await loader.loadAsync('./guardian.glb');
      const picture = masonry(vigil, guardian);
      try {
        const file = await loader.loadAsync('./shadow.glb');
        const king = cast(file, 'shadow', 'Kneel', .94);
        king.group.scale.setScalar(3.65);
        king.group.visible = false;
        picture.group.add(king.group);
        picture.king = king;
        return picture;
      } catch (error) {
        disposeModel(picture.group);
        throw error;
      }
    },
    show(_, picture) {
      plain.visible = !picture;
      shown = picture;
      if (picture) {
        parent.add(picture.group);
        // Cold Continue can already be showing the conversation. Keep the
        // same skyline for that shot, even if the full road arrives midway.
        picture.ridge.visible = !roof.visible;
        roof.add(picture.ridge);
      }
    },
    drop(picture) {
      // The stage owner already frees the attached group on disposal.
      if (!gone || !picture.group.parent) disposeModel(picture.group);
      // The ridge uses the same statue geometry and material as the road.
      picture.ridge.removeFromParent();
      picture.group.removeFromParent();
    }
  });
  return {
    update(run, closest, lead) {
      const near = run.level === 'summit' || run.part === 'hearth' && run.tale?.phase === 'bridge';
      const now = performance.now();
      stream.want(near ? 'summit' : null, now);
      stream.update(now);
      if (shown && !roof.visible) shown.ridge.visible = true;
      if (shown && run.level === 'summit') shown.light(closest, lead, run.stepName === 'let' || run.stepName === 'dawn');
      return shown?.king;
    },
    dispose() { gone = true; stream.dispose(); }
  };
}
