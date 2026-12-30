import * as THREE from 'three';
import { daybreak, framing } from './daybreak.js';
import { onLanding, bladeShift } from './dawn-actors.js';
import { cast, lookout, resting } from './cast.js';
import { sourceArcs } from './night.js';

const rock = 0x504966, stone = 0xb4a39e;
const { PI } = Math;

// Distances and half-extents in metres. Batch the repeated rock and steps,
// keeping the textures and skeletons of the cast out of the scenery batches.
function relief(parent) {
  const box = new THREE.BoxGeometry(2, 2, 2), hill = new THREE.IcosahedronGeometry(1, 1);
  const drum = new THREE.CylinderGeometry(.89, 1, 2, 12);
  const tip = new THREE.ConeGeometry(1, 2, 9);
  const pose = new THREE.Object3D(), batches = new Map();
  function put(shape, color, x, y, z, w, h, d, yaw = 0, roll = 0) {
    if (!batches.has(shape)) batches.set(shape, []);
    pose.position.set(x, y, z);
    pose.scale.set(w, h, d);
    pose.rotation.set(0, yaw, roll);
    pose.updateMatrix();
    batches.get(shape).push([pose.matrix.clone(), new THREE.Color(color)]);
  }
  function finish(pavers) {
    const material = new THREE.MeshStandardMaterial({ roughness: .96 });
    const painted = new THREE.MeshStandardMaterial({ roughness: .96, vertexColors: true });
    for (const [geometry, rows] of batches) {
      const mesh = new THREE.InstancedMesh(geometry, geometry.attributes.color ? painted : material, rows.length);
      rows.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      // Warm-up sorts a single instance. Cache bounds for the full static batch first.
      if (geometry === pavers) mesh.name = 'Summit landing tiles';
      mesh.computeBoundingSphere();
      parent.add(mesh);
    }
  }
  return { put, finish, box, hill, drum, tip };
}

export function headlands(parent) {
  const { put, finish, hill, drum, tip, box } = relief(parent);
  // Land below the camp slab and the Watcher's separate seat west of it.
  put(hill, rock, 0, -11.5, 100, 11, 11.4, 15.5);
  const { x, z } = lookout;
  put(hill, rock, x, -11, z, 7.5, 11, 7.4);
  // The Watcher's mossy seat ends west of the walkable gap.
  put(drum, 0x49475e, x, -1.34, z, 6.6, 1.23, 6.2);
  put(drum, 0x496259, x, -.176, z, 5.99, .176, 5.62);
  for (let j = 0; j < 25; j++) {
    const a = j * 2 * PI / 25;
    const px = x + 5.47 * Math.cos(a), pz = z + 5.02 * Math.sin(a);
    const width = .71 + .17 * Math.cos(2 * j), high = 1.55 + .51 * Math.sin(3 * j);
    put(hill, 0x45435b, px, -high - .13, pz, width * 1.25, high, width * 1.53, a);
    put(hill, j % 3 ? 0x425d55 : 0x526a58, px, -.121, pz, width * 1.23, .24, width * 1.42, a);
  }
  for (let i = 0; i < 7; i++) {
    const sx = x + 3.6 + .54 * i, sz = z + 4.2 + .71 * i;
    put(hill, 0x454259, sx, -4.48, sz, 1.73, 4.16, 1.64);
    put(hill, i % 2 ? 0x3c554f : 0x455d54, sx, -.44, sz, 1.48, .37, 1.45);
  }
  for (let j = 0; j < 10; j++) {
    const px = x - 5.56 + .84 * j, pz = z - 4.65 - .52 * Math.cos(j);
    const y = .56 + .64 * Math.cos(2 * j) + .88 * Math.abs(Math.cos(j * .36));
    put(hill, 0x494961, px, y - 3.7, pz, 1.53, 3.67, 1.58, .24 * j);
    put(hill, 0x3d554f, px, y - .16, pz, 1.24, .33, 1.31, .24 * j);
  }
  // Spall along the lip of the seat, with a taller ridge behind the dome.
  for (const [dx, dz, top, w] of [[-4, 4, .6, 2.5], [-1, 5, .2, 1.7], [2, 4.6, .1, 2],
    [-7, 0, 3, 3.3], [-7, -5, 5.7, 4.2], [-4, -8, 4.1, 2.8]]) {
    put(hill, rock, x + dx, top - 7, z + dz, w, 7, w * .9);
    put(drum, 0x42405d, x + dx, top - 4, z + dz, w * .69, 4, w * .64, dx, .14);
    put(hill, 0x465a56, x + dx - .4, top - .24, z + dz, w * .54, .45, w * .5, dz, -.22);
  }
  // Recess the buttresses under both edges, leaving air across the break.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const h = 2.4 + (j % 3) * .55;
      put(hill, 0x494b6a, side * (7.6 + .35 * Math.cos(j)), -h - .18, 90.5 + j * 3.96, 2.2, h, 2.2);
    }
    put(hill, 0x474262, side * 3.1, -6.04, 86.5, 4.2, 5.93, 4.1);
    for (let j = 0; j < 3; j++) {
      const xx = side * (2.85 - .62 * j), y = -2.55 - 2.1 * j;
      put(hill, 0x464462, xx, y, 84.55 + j * .39, 2.14, 2.21, 2.44);
      put(hill, 0x383859, xx, y, 73.57 - j * .36, 1.53, 2.34, 2.34);
    }
  }
  // The peaks are spurs of one descending ridge. A bluff and two
  // saddles break the outline behind the four lit shrines.
  put(hill, 0x414060, -19, -3, 47, 11, 12, 27, -.13);
  put(hill, 0x373755, -14.8, -.9, 36, 8.5, 11.8, 16, .34);
  const arcs = [], sources = [[-18.5, 63, 9.8], [-17.5, 49, 11.4], [-15.2, 35, 13.8], [-9, 34, 12.3]];
  for (let i = 0; i < 4; i++) {
    const [x, z, y] = sources[i];
    put(drum, 0x504c6b, x, y - 7, z, 2.24, 7, 2.64, i);
    for (let j = 0; j < 13; j++) {
      const a = j * 2.4 + i, r = 1.92 + .14 * j;
      const px = x + r * Math.cos(a), pz = z + r * Math.sin(a);
      const top = y - .16 * j + .61 * Math.sin(j + i * 3);
      put(drum, j % 2 ? 0x474967 : 0x3d415e, px, top - 5, pz, .84, 5, 1.18, a, .09 * Math.cos(a));
      if (j % 3) put(hill, 0x3d6059, px, top, pz, .96, .34, 1.08, a);
      if (j % 4 === 1) {
        put(box, stone, px, top + .35, pz, .38, .42, .42, a);
        put(tip, 0x684858, px, top + 1.01, pz, .63, .31, .63);
      }
    }
    put(drum, stone, x, y + .17, z, .53, .17, .53);
    put(tip, 0xff9b22, x, y + .93, z, .48, .75, .48);
    const end = 73 - i * 3;
    // Terminate on the coping, outside the walking line and enemy tells.
    const arc = new THREE.CubicBezierCurve3(
      new THREE.Vector3(x, y + 1, z), new THREE.Vector3(x, 16 + .45 * i, z - 2),
      new THREE.Vector3(-6 + (i - 1.5) * 1.08, 13.8 - i, end - 8), new THREE.Vector3(-4, 1, end));
    arcs.push(arc);
  }
  parent.add(sourceArcs(arcs));
  finish();
}

// The last tread lies at z=-51, y=18. Look out from the landing towards
// the island (+Z); local -Z is away from the eye. Nothing here is a collider.
function paving() {
  const p=[],index=[];
  // A solid low lip on each side. At full size the joint spans several
  // pixels instead of an occasional glimpse of the dark foundation.
  for(const [x,y,z] of [[.945,-.26,.50],[.945,-.016,.50],[.931,0,.486]]){
    const base=p.length/3;
    p.push(-x,y,-z,-x,y,z,x,y,z,x,y,-z);
    if(base)for(let i=0;i<4;i++){
      const a=base+i,b=base+(i+1)%4;
      index.push(a-4,b-4,b,a-4,b,a);
    }
  }
  index.push(8,9,10,8,10,11);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setIndex(index);
  const tiles=g.toNonIndexed();
  tiles.computeVertexNormals();
  return tiles;
}

export function morning(parent, files) {
  const roof = new THREE.Group();
  roof.name = 'Summit dawn';
  roof.rotation.y = PI;
  roof.position.set(0, 18, -57.7);
  parent.add(roof);
  const { put, finish, box, hill } = relief(roof);
  const sky = daybreak(roof, files);

  // The full width of the upper landing, then the real half-metre descent.
  put(box, rock, 0, -8, .3, 13, 7.75, 7);
  // A continuous bed immediately below the joints. No daylight through the seams.
  put(box, 0x986f70, 0, -.148, .30, 13, .11, 7);
  const tile=paving();
  for (let i = 0; i < 14; i++) {
    const z = -6.2 + i;
    for (let j = -7; j <= 7; j++) {
      const x = j * 1.89 + .79 * (i % 2);
      put(tile, (j + i) % 3 ? 0xd1a49a : 0xdcae99, x, 0, z, 1, 1, 1);
    }
  }
  for (let i = 0; i < 36; i++) {
    put(box, stone, 0, -.78 - i * .5, -7.2 - i, 5, .28, .5);
  }
  // Both arms rest forward on his knees, clear of the cloth pooled behind him.
  const teacher = resting(files.keeper, 'keeper', { facing: 2.8, glance: -.38 });
  teacher.position.set(-1.04, 0, -5.12);
  teacher.scale.setScalar(1.14);
  const boy = resting(files.hero, 'hero', { facing: 2.82, support: true });
  boy.position.set(.07, 0, -5.48);
  boy.scale.setScalar(1.18);
  const lamp = cast(files.lantern, 'lantern', 'DoorOpen', .995).group;
  lamp.position.set(1.06, 0, -5.29);
  // View into the opening and across the hinged frame, not edge-on to it.
  lamp.rotation.y = -.67;
  lamp.scale.setScalar(1.87);
  const pane = lamp.getObjectByName('LanternPane');
  if (pane) pane.visible = false;
  roof.add(teacher, boy, lamp);
  const orrin = resting(files.orrin, 'orrin', { facing: -1.43, glance: -.17, support: true });
  orrin.position.set(1.63, 0, -6.43);
  roof.add(orrin);
  const contact = onLanding(roof, teacher, boy, orrin, lamp);
  const cloth = [];
  orrin.traverse(o => {
    if (!o.isMesh) return;
    o.material.transparent = true;
    cloth.push(o.material);
  });
  const sparks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1),
    new THREE.MeshBasicMaterial({ color: 0xffdf83 }), 132);
  sparks.name = 'Summit sparks';
  sparks.frustumCulled = false;
  const ember = new THREE.Matrix4();
  roof.add(sparks);
  const shard = (g, c, x, y, z, ...rest) => put(g, c, x + bladeShift.x, y, z + bladeShift.z, ...rest);
  // The broken edge faces the camera. Two bevels meet at a notch.
  shard(hill, 0xeaa246, .074, .061, -4.96, .069, .063, .064);
  shard(box, 0x713e27, .22, .055, -4.93, .137, .042, .043, -.18);
  shard(box, 0xffbb47, .37, .063, -4.90, .034, .064, .141, -.18);
  const outline = [[0, -.071], [.369, -.084], [.296, -.014], [.383, .043], [.338, .079], [0, .071]];
  const blade = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z))));
  blade.rotateX(-PI / 2);
  shard(blade, 0xf4e3cc, .37, .061, -4.90, 1, 1, 1, -.18);
  shard(box, 0x796c88, .52, .038, -4.87, .151, .021, .072, -.18);
  finish(tile);
  return { roof, dissolve(t, aspect) {
    sky(aspect);
    contact.visible = t < 1;
    contact.material.opacity = 1-t;
    orrin.visible = t < 1;
    for (const m of cloth) m.opacity = .88 * (1 - t);
    sparks.visible = t > 0 && t < 1;
    if (!sparks.visible) return;
    for (let i = 0; i < sparks.count; i++) {
      const a = i * 2.4, u = Math.max(0, (t - .003 * i) / (1 - .003 * i));
      const r = Math.sin(Math.PI * u) * .029 * (1 + 2 * u);
      const z = 75 * u * u;
      sparks.setMatrixAt(i, ember.makeScale(r, r, r).setPosition(
        orrin.position.x + Math.sin(a) * (.28 + z * .18) + z * .19,
        .16 + i / sparks.count + u * 4 - z * .13 + Math.sin(a + 4 * u) * u, orrin.position.z - z));
    }
    sparks.instanceMatrix.needsUpdate = true;
  } };
}

// The queue can run behind the gifts. Latch the actual reply even on a
// frame without a draw. A pause, gap or later line cannot bring Orrin back.
export function dawnCut() {
  let answered = false, start;
  return {
    spoken(name) { if (name === 'dawnLantern') answered = true; },
    reset() { answered = false; start = undefined; },
    frame(age) {
      if (!answered) return 0;
      start ??= age;
      return THREE.MathUtils.smoothstep(age, start, start + 66);
    }
  };
}

export function frameMorning({ shot, camera }, wide = 1) {
  const {spread,lens}=framing(camera.aspect,wide);
  const blend=(portrait,landscape)=>THREE.MathUtils.lerp(portrait,landscape,spread);
  const cut=(a,b)=>THREE.MathUtils.lerp(a,b,wide);
  const height=cut(blend(2.69,1.82),blend(3.32,1.49));
  const z=cut(blend(-60.45,-58.86),blend(-59.50,-57.625));
  const x=cut(blend(-2.87,-1.88),blend(.13,-.50));
  shot.at.set(x,18+height,z);
  shot.to.set(x+blend(3.42,2.93)*(1-wide),18+height-cut(blend(2.83,2.58),blend(3.23,1.85)),z+10);
  shot.lens=lens;
  shot.free=true;
  shot.on=1;
}
