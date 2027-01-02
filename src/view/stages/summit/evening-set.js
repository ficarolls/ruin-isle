import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HOUSES } from '../../../levels/isle/hearth/village.js';

// A fixed view of the north side. Use only the square and the facades in
// this sightline, with the original quantized buffers and atlas. No stream,
// island clone, villagers, or change of buildings halfway through a line.
export function backcloth(room, home, file, origin) {
  const scene = file.scene;
  scene.updateMatrixWorld(true);
  const atlas = scene.getObjectByName('Paving').material.map;
  const wall = new THREE.MeshStandardMaterial({ map: atlas, color: 0xc5d6ff, roughness: .94 });
  const glow = new THREE.MeshBasicMaterial({ map: atlas, color: new THREE.Color(2.5, 1.8, 1.14) });
  const village = new THREE.Group();
  village.position.copy(origin).negate();
  room.add(village);
  function use(name, material) {
    const source = scene.getObjectByName(name);
    const mesh = new THREE.Mesh(source.geometry, material);
    mesh.name = 'Supper ' + name;
    source.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    village.add(mesh);
  }
  for (const name of ['Paving', 'SquareProps', 'TreeCrown', 'Tower', 'Look2']) use(name, wall);
  use('Look3', glow);
  for (const [i, h] of HOUSES.entries()) {
    if (h.z >= origin.z) continue;
    use('House' + i, wall);
    use('House' + i + 'Glass', glow);
  }
  // The sky shader is already centred on the camera. Share the actual
  // dusk, cloud motion and stars with the shot that opens the credits.
  const sky = home.children.find(o => o.material?.uniforms?.uClouds);
  if (sky) room.add(sky.clone(false));
  const landing = home.getObjectByName('isle-body');
  if (landing) {
    const base = new THREE.Mesh(landing.geometry, landing.material);
    base.name = 'Supper ground';
    village.add(base);
  }
}

// Bake the small stationary pieces once. The repeated stools and lamps
// are instanced separately, since the seating can change on Continue.
export function boards(count) {
  const pieces = [];
  for (let i = -count; i <= count; i++) {
    pieces.push(new THREE.BoxGeometry(2.47, .083, .258).translate(0, .285, i * .258));
  }
  for (const x of [-.95, .95]) pieces.push(new THREE.BoxGeometry(.126, .25, .66).translate(x, .125, 0));
  const g = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return g;
}

function wick() {
  const profile = [[0,0],[.053,.022],[.069,.069],[.058,.117],[.033,.165],[.021,.217],[0,.272]];
  const g = new THREE.LatheGeometry(profile.map(([x,y]) => new THREE.Vector2(x,y)), 9);
  const pos = g.attributes.position, colours = [];
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / .272;
    pos.setX(i, pos.getX(i) + .044 * t * t - .014 * Math.sin(t * 5));
    colours.push(2.2, 1.75 - 1.54 * t, .88 * (1 - t) ** 4);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return g;
}

export function setting(room, wood, brass, capacity) {
  const form = new THREE.Object3D();
  function batch(name, geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.count = 0;
    room.add(mesh);
    return mesh;
  }
  function add(mesh, x, y, z, w, h, d, tilt = 0, yaw = 0) {
    form.position.set(x, y, z);
    form.scale.set(w, h, d);
    form.rotation.set(0, yaw, tilt, 'YXZ');
    form.updateMatrix();
    mesh.setMatrixAt(mesh.count++, form.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }
  const stools = batch('Supper supports', new THREE.CylinderGeometry(1, .92, 1, 12), wood, capacity * 2);
  const dish = [[0,0],[.078,0],[.084,.014],[.072,.026],[.13,.079],[.126,.092],[.105,.084],[0,.043]];
  const cups = batch('Fire cups', new THREE.LatheGeometry(dish.map(([x,y]) => new THREE.Vector2(x,y)), 14), brass, capacity);
  const flames = batch('Supper flames', wick(), new THREE.MeshBasicMaterial({ vertexColors: true }), capacity + 3);
  const shade = batch('Supper contact', new THREE.PlaneGeometry(2,2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `varying vec2 vDelta;
        void main() {
          vDelta = 2. * uv - 1.;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `varying vec2 vDelta;
        void main() {
          float weight = 1. - smoothstep(.03, 1., dot(vDelta, vDelta));
          gl_FragColor = vec4(.014, .009, .028, .66 * weight);
        }`
    }), capacity * 5 + 5);
  function contact(x, y, z, w, d, yaw = 0) { add(shade, x, y, z, w, 1, d, 0, yaw); }
  function set(places, footprints, actors) {
    stools.count = cups.count = shade.count = 0;
    contact(0, .003, 4.65, 1.44, .64);
    for (const x of [-.95, .95]) contact(x, .005, 4.65, .23, .46);
    contact(.02, .332, 4.84, .21, .14);
    for (const [id, x, z, bx, bz] of places) {
      const guest = id !== 'hero' && id !== 'keeper';
      const height=id==='mirel' ? .31 : .13;
      add(stools, x, height/2, z, .31, height, .31);
      contact(x, .006, z, .63, .54);
      const yaw=actors.get(id).rotation.y;
      for (const foot of footprints.get(id)) {
        const dx=foot.x*Math.cos(yaw) + foot.z*Math.sin(yaw);
        const dz=foot.z*Math.cos(yaw) - foot.x*Math.sin(yaw);
        contact(x+dx, .003, z+dz, .143, .205, yaw);
      }
      if (guest) add(stools, bx, .15, bz, .15, .30, .15);
      contact(bx, guest ? .007 : .331, bz, .235, .19);
      add(cups, bx, guest ? .3 : .327, bz, 1, 1, 1);
    }
  }
  function burn(places, t) {
    flames.count = 0;
    // Three overlapping, unequal tongues spiral from a common bed. Their
    // roots are down in the brazier, clear of the silhouettes of the pair.
    const sway = .11 * Math.sin(3.3*t) + .043 * Math.sin(7.2*t);
    add(flames, -.09, .47, -.12, 4.8, 3.95 + .51*Math.sin(4.1*t), 4.1, .1+sway, .55);
    add(flames,  .11, .52,  .09, 3.4, 2.44 + .38*Math.sin(5.6*t+.2), 3.7, -.19+sway, -.86);
    add(flames, -.18, .53,  .13, 2.6, 1.83 + .47*Math.sin(6.3*t-.8), 2.8, .31-sway, 1.98);
    for (let i = 0; i < places.length; i++) {
      const [id,,, x, z] = places[i];
      add(flames, x, id === 'keeper' || id === 'hero' ? .39 : .363, z,
        .96, .91 + .1 * Math.sin(t * 9 + i), .96, .14 * Math.sin(t * 5 + i));
    }
  }
  return { set, burn };
}
