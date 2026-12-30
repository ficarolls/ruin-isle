import * as THREE from 'three';
import { kitGeometry } from '../vigil/bridge.js';
import { cast, dressAtDawn, lookout, resting, wrapOf } from './cast.js';

const rock = 0x504966, stone = 0xb4a39e;
const { PI } = Math;
export const shoulders = [[-11.3, -20, -4.5], [-15.8, -34, -2.3]];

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
  function finish() {
    const material = new THREE.MeshStandardMaterial({ roughness: .96 });
    const painted = new THREE.MeshStandardMaterial({ roughness: .96, vertexColors: true });
    for (const [geometry, rows] of batches) {
      const mesh = new THREE.InstancedMesh(geometry, geometry.attributes.color ? painted : material, rows.length);
      rows.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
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
  put(drum, stone, x, -1.15, z, 6.6, 1.15, 6.2);
  // Spall along the lip of the seat, with a taller ridge behind the dome.
  for (const [dx, dz, top, w] of [[-4, 4, .6, 2.5], [-1, 5, .2, 1.7], [2, 4.6, .1, 2],
    [-7, 0, 3, 3.3], [-7, -5, 5.7, 4.2], [-4, -8, 4.1, 2.8]]) {
    put(hill, rock, x + dx, top - 7, z + dz, w, 7, w * .9);
    put(drum, 0x42405d, x + dx, top - 4, z + dz, w * .69, 4, w * .64, dx, .14);
    put(hill, 0x465a56, x + dx - .4, top - .24, z + dz, w * .54, .45, w * .5, dz, -.22);
  }
  // A worn circle of grass anchors the company without adding a step.
  put(drum, 0x7a8247, -4, -.012, 98, 3.77, .018, 3.5);
  put(drum, 0x9e8347, -4, -.008, 98, 1.51, .02, 1.37);
  const thread = new THREE.MeshBasicMaterial({ color: 0xffc468 });
  // The peaks are spurs of one descending ridge. A bluff and two
  // saddles break the outline behind the four lit shrines.
  put(hill, 0x414060, -19, -3, 47, 11, 12, 27, -.13);
  put(hill, 0x373755, -14.8, -.9, 36, 8.5, 11.8, 16, .34);
  const sources = [[-18.5, 63, 9.8], [-17.5, 49, 11.4], [-15.2, 35, 13.8], [-9, 34, 12.3]];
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
      new THREE.Vector3(-6, 13.8 - i, end - 8), new THREE.Vector3(-4, 1, end));
    parent.add(new THREE.Mesh(new THREE.TubeGeometry(arc, 22, .067, 5, false), thread));
  }
  const moon = new THREE.Mesh(new THREE.IcosahedronGeometry(8, 2),
    new THREE.MeshBasicMaterial({ color: 0xd2e1ff }));
  moon.position.set(-102, 45, -56);
  parent.add(moon);
  finish();
}

// Trace the coast from the west cliff, through the two points either
// side of the wrecks, round the arch and back behind the great tree.
// Each bearing has its own cliff height. The central shelf stays level
// beneath the houses. The last strip continues below the waterline.
const water = -9.8;
function coastline() {
  const shore = [
    [6, -88, -7.4], [6.8, -81, -8.1], [6, -76, -8.7], [8, -73, -8.5],
    [10, -70, -8.9], [13, -74, -9.2], [17, -75, -9.8], [21, -73, -9.5],
    [24, -69, -8.1], [29, -72, -8.5], [29, -77, -7.6], [37, -79, -8.6],
    [41, -85, -7.9], [38, -91, -6.9], [40, -97, -7.1], [34, -102, -6.5],
    [28, -103, -7.7], [24, -99, -7.3], [18, -104, -6.3], [13, -102, -6.5],
    [9, -105, -7.1], [5, -100, -6.4], [6, -96, -7.1], [5, -94, -7]
  ];
  const centre = [17, -7.45, -84], points = [], colors = [];
  function face(a, b, c, tint) {
    points.push(...a, ...b, ...c);
    const { r, g, b: blue } = new THREE.Color(tint);
    for (let i = 0; i < 3; i++) colors.push(r, g, blue);
  }
  const rings = shore.map(([x, z, y]) => {
    const at = (radius, h) => [17 + (x - 17) * radius, h, -84 + (z + 84) * radius];
    return [at(.55, centre[1]), at(.94, y), at(1, y - .35), at(1.06, water - 1)];
  });
  rings.forEach((a, i) => {
    const b = rings[(i + 1) % rings.length];
    face(centre, a[0], b[0], 0x819849);
    const tints = [i % 2 ? 0x71924d : 0x648b48, 0x536f46, i >= 4 && i < 8 ? 0xcba572 : 0x766983];
    for (let j = 0; j < tints.length; j++) {
      face(a[j], a[j + 1], b[j + 1], tints[j]);
      face(a[j], b[j + 1], b[j], tints[j]);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
}

function archipelago(parent, far) {
  const { put, finish, hill, tip } = relief(parent);
  // High country behind the village, split by the saddle below the arch.
  for (const [x, z, top, w, d] of [[7, -93, -5.6, 5, 7], [11, -90, -4.9, 7.3, 7],
    [18, -97, -4.7, 5, 6], [23, -95, -5.6, 6, 5], [30, -92, -5.3, 8, 9],
    [35, -86, -6.6, 5, 6], [6, -81, -6.4, 4, 5], [25, -76, -7, 4, 5]]) {
    put(hill, 0x56516d, x, top - 4.4, z, w, 4.35, d);
    put(hill, 0x567d53, x, top - 1.52, z, w * .9, 1.6, d * .91);
  }
  for (const [x, z, w] of [[6, -74, 1.4], [8, -70, 1], [12, -69, .72], [23, -68, 1.4],
    [29, -71, 1.72], [31, -73, .88], [34, -75, 1.19]]) {
    put(hill, 0x776c89, x, water - .21, z, w, w * 1.17, w * .74, x);
  }
  // Staggered woods hug the slopes and leave the village and the cove
  // open. Two uneven tree lines pick out the path back to the meadow.
  for (const [x, z, level, width, depth] of [[7, -88, -5.8, 4, 5], [15, -96, -5.2, 6, 4],
    [24, -92, -5.9, 5, 6], [31, -84, -6.2, 5, 4], [9, -78, -7.4, 3.6, 3], [23, -77, -7.1, 4.1, 3]]) {
    for (let i = 0; i < 28; i++) {
      const angle = i * 2.4 + x, r = Math.sqrt(i / 28);
      const radius = 1.09 + .34 * Math.sin(i * 1.7 + z);
      const y = level - 1.32 * r * r;
      put(hill, [0x326657, 0x467851, 0x71924b, 0x547f56][i % 4],
        x + width * r * Math.cos(angle), y, z + depth * r * Math.sin(angle), radius, radius * 1.1, radius, angle);
    }
  }
  // Broken bands follow the shallow water rather than the horizon.
  for (let i = 0; i < 56; i++) {
    const x = 1 + (i * 17) % 34 + Math.sin(i), z = -67 + 11 * Math.sin(2.4 * i);
    put(hill, i % 3 ? 0x81d5cf : 0xc5ecdc, x, water, z, .45 + .32 * Math.cos(i), .042, .115, .3 * Math.sin(i));
  }
  // The island silhouettes in far.glb are authored at their island coordinates.
  const scale = .084;
  for (const name of ['Tree', 'TreeCrown']) {
    put(far(name), 0xffffff, 11 + 135 * .16, -6.48, -90 + 245 * .11, .16, .044, .11);
  }
  put(far('Mountain'), 0xffffff, 30 - 156 * scale, -6.55, -92 + 225 * scale, scale, scale, scale);
  put(far('Village'), 0xffffff, 17, -7.8, -83 + 180 * .18, .18, .18, .18);
  put(far('Wrecks'), 0xffffff, 17, water + .11, -65 + 327 * .084, .084, .114, .084);
  for (let i = -1; i <= 1; i++) {
    put(tip, i ? 0xef6522 : 0xffcc4a, 17 + .47 * i, -6.1, -83, .63, i ? 1.18 : 1.91, .62, 0, -.26 * i);
  }
  finish();
}

// The last tread lies at z=-51, y=18. Look out from the landing towards
// the island (+Z); local -Z is away from the eye. Nothing here is a collider.
export function morning(parent, files) {
  const roof = new THREE.Group();
  roof.name = 'Summit dawn';
  roof.rotation.y = PI;
  roof.position.set(0, 18, -57.7);
  parent.add(roof);
  const { put, finish, box, drum, hill } = relief(roof);
  // far.glb tags each piece by its original colour (tools/far.py). Keep
  // the roofs distinct from the walls, and the tree's roots from its hill.
  function far(name) {
    const geo = kitGeometry(files.far.scene.getObjectByName(name));
    const { color } = geo.attributes, tint = new THREE.Color();
    for (let i = 0; i < color.count; i++) {
      const r = color.getX(i), g = color.getY(i);
      let hex;
      if (name === 'Village') hex = r - g > .055 ? 0xb84836 : 0xffdda1;
      else if (name === 'Tree') hex = g > .28 ? 0x83a04d : 0x88472e;
      else if (name === 'Mountain') hex = r < .21 ? 0x594568 : r < .3 ? 0x796483 : 0xa28c9a;
      else hex = name === 'TreeCrown' ? 0xf3a323 : 0x693d42;
      tint.setHex(hex);
      color.setXYZW(i, tint.r, tint.g, tint.b, 1);
    }
    return geo;
  }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(680, 24, 12),
    new THREE.MeshBasicMaterial({ color: 0xffc5aa, side: THREE.BackSide }));
  // The bay opens into three shelves of water. The far lip meets the
  // sky below the sun, with no disc edge behind the island.
  const sea = new THREE.PlaneGeometry(1200, 1200, 1, 8);
  const depths = [-590, -236, -140, -92, -65, -39, -26, 0, 580];
  const blues = [0xf9c4ac, 0xb49cbd, 0x798db5, 0x437da2, 0x47b2bc, 0x246a91, 0x535988, 0x8c83a1, 0x555486];
  const tint = [];
  depths.forEach((depth, i) => {
    for (let side = 0; side < 2; side++) {
      sea.attributes.position.setXYZ(2 * i + side, side ? 600 : -600, water, depth);
      tint.push(...new THREE.Color(blues[i]).toArray());
    }
  });
  sea.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  roof.add(sky, new THREE.Mesh(sea, new THREE.MeshBasicMaterial({ vertexColors: true })));
  const sun = new THREE.Mesh(new THREE.IcosahedronGeometry(3.6, 2),
    new THREE.MeshBasicMaterial({ color: 0xffeda6 }));
  sun.position.set(28, .1, -113);
  roof.add(sun);

  // The full width of the upper landing, then the real half-metre descent.
  put(box, rock, 0, -8, .3, 13, 7.75, 7);
  for (let i = 0; i < 14; i++) {
    const z = -6.2 + i;
    for (let j = -7; j <= 7; j++) {
      const x = j * 1.89 + .79 * (i % 2);
      put(box, (j + i) % 3 ? 0xdab49b : 0xe5c5a4, x, -.15, z, .94, .15, .495);
    }
  }
  for (let i = 0; i < 36; i++) {
    put(box, stone, 0, -.28 - i * .5, -7.2 - i, 5, .28, .5);
  }
  // The ridge along the stair carries the statues. Their platforms stop
  // short of Halden's head, also in portrait.
  for (const [x, z, y] of shoulders) {
    put(hill, rock, x, y - 7, z, 8, 7.2, 10);
    put(drum, stone, x, y - .55, z, 3.6, .55, 3.6);
    put(hill, 0x82718a, x + 4, y - 6, z - 1, 4, 5.5, 7);
  }
  // The ascending stair turns towards the temple above the two bowls.
  put(hill, 0x685b78, -25, -10, -41, 17, 15, 16);
  for (let i = 0; i < 33; i++) {
    put(box, stone, -10.4 - .41 * i, -7.3 + .31 * i, -24 - .47 * i, 2.5, .28, .53, .72);
  }
  put(drum, rock, -23.8, -4.4, -40, 8, 7.5, 9);
  // Keep the island, its forest, houses, reefs and ships anchored to
  // the same sea level when bringing the headlands towards the lens.
  const bay = new THREE.Group();
  bay.scale.set(1.04, 1.37, 1.1);
  bay.position.set(0, water * (1 - bay.scale.y), 24);
  roof.add(bay);
  bay.add(coastline());
  archipelago(bay, far);

  // Both arms rest forward on his knees, clear of the cloth pooled behind him.
  const teacher = resting(files.keeper, 'keeper', { facing: 2.8, glance: -.38 });
  teacher.position.set(-1.04, 0, -5.12);
  teacher.scale.setScalar(1.14);
  const boy = resting(files.hero, 'hero', { facing: 2.66, support: true });
  boy.position.set(.07, 0, -5.48);
  boy.scale.setScalar(1.18);
  wrapOf(boy, false);
  dressAtDawn(teacher, boy);
  const lamp = cast(files.lantern, 'lantern', 'DoorOpen', .995).group;
  lamp.position.set(1.19, 0, -5.29);
  // View into the opening and across the hinged frame, not edge-on to it.
  lamp.rotation.y = -.67;
  lamp.scale.setScalar(1.87);
  const pane = lamp.getObjectByName('LanternPane');
  if (pane) pane.visible = false;
  roof.add(teacher, boy, lamp);
  const orrin = resting(files.orrin, 'orrin', { facing: -1.27, glance: -.25, support: true });
  orrin.position.set(1.16, 0, -6.59);
  roof.add(orrin);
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
  // The broken edge faces the camera. Two bevels meet at a notch.
  put(hill, 0xeaa246, .074, .061, -4.84, .069, .063, .064);
  put(box, 0x713e27, .22, .055, -4.81, .137, .042, .043, -.18);
  put(box, 0xffbb47, .37, .063, -4.78, .034, .064, .141, -.18);
  const outline = [[0, -.071], [.369, -.084], [.296, -.014], [.383, .043], [.338, .079], [0, .071]];
  const blade = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z))));
  blade.rotateX(-PI / 2);
  put(blade, 0xf4e3cc, .37, .061, -4.78, 1, 1, 1, -.18);
  put(box, 0x796c88, .52, .038, -4.75, .151, .021, .072, -.18);
  finish();
  return { roof, dissolve(t) {
    orrin.visible = t < 1;
    for (const m of cloth) m.opacity = .88 * (1 - t);
    sparks.visible = t > 0 && t < 1;
    if (!sparks.visible) return;
    for (let i = 0; i < sparks.count; i++) {
      const a = i * 2.4, u = Math.max(0, (t - .003 * i) / (1 - .003 * i));
      const r = Math.sin(Math.PI * u) * .029 * (1 + 2 * u);
      const z = 75 * u * u;
      sparks.setMatrixAt(i, ember.makeScale(r, r, r).setPosition(
        1.16 + Math.sin(a) * (.28 + z * .18) + z * .19,
        .16 + i / sparks.count + u * 4 - z * .13 + Math.sin(a + 4 * u) * u, -6.59 - z));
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
  const portrait = camera.aspect < 1;
  // Start over Orrin's side so his silhouette falls on water. The small
  // orbit brings the village back between the faces and the open lantern.
  const three = 1 - wide;
  const height = portrait ? 2.18 + .51 * three : 1.53 + .29 * three;
  const z = portrait ? -59.14 - .69 * three : -57.88 - .98 * three;
  const x = portrait ? .14 - 2.15 * three : -.54 - 1.34 * three;
  shot.at.set(x, 18 + height, z);
  shot.to.set(x + (portrait ? 2.63 : 2.95) * three,
    18 + height - (portrait ? 2 + .83 * three : 1.68 + .9 * three), z + 10);
  shot.lens = portrait ? 60 + 2 * wide : 35 + 4 * wide;
  shot.free = true;
  shot.on = 1;
}
