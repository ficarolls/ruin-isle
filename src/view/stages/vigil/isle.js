// The isle far to the south, seen only in the ending's high shot (storyboard card 19): where the four sparks fall. Seen
// from above the temple looking south: the meadow far in the middle, the forest at the right (west), the mountain with
// the round hole through its peak at the left (east), the bay near below (its north shore). One moonlit height field
// with its colours in the vertices, the sea, the forest and the hole: four draws, hidden but in that shot.
import * as THREE from 'three';

const SEA = -20;
export const ISLE = {
  centre: new THREE.Vector3(0, SEA + 2, 500), radius: 230,
  meadow: new THREE.Vector3(0, SEA + 5, 540), forest: new THREE.Vector3(-150, SEA + 12, 470),
  mountain: new THREE.Vector3(160, 62, 470), bay: new THREE.Vector3(30, SEA, 300)
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x, z, at, s) => Math.exp(-((x - at.x) ** 2 + (z - at.z) ** 2) / (2 * s * s));

/** The land's height over the sea at world x, z, and how much of it is land (1) or sea floor (0). */
export function isleHeight(x, z) {
  const lx = x - ISLE.centre.x, lz = z - ISLE.centre.z, a = Math.atan2(lz, lx);
  const coast = ISLE.radius * (1 + .12 * Math.sin(a * 5) + .07 * Math.sin(a * 11 + 1.3) + .03 * Math.sin(a * 23 + .4));
  const land = smooth(1.04, .86, Math.hypot(lx, lz) / coast);
  const roll = 2.2 * Math.sin(x * .031 + 1.1) * Math.sin(z * .027) + 1.3 * Math.sin(x * .071 - z * .053);
  let h = land * (5 + roll * land) - 7 * (1 - land);
  h += 92 * bump(x, z, ISLE.mountain, 46) + 18 * bump(x, z, ISLE.mountain, 110);
  h += 6 * bump(x, z, ISLE.forest, 60);
  h -= 16 * bump(x, z, ISLE.bay, 42);
  h -= 3 * bump(x, z, ISLE.meadow, 60) * land;
  return { h, land };
}

// Each landing mark sits on the ground there (the bay on the water).
for (const at of [ISLE.meadow, ISLE.forest, ISLE.mountain]) at.y = SEA + isleHeight(at.x, at.z).h + 1;

export function makeIsle() {
  const group = new THREE.Group();
  // The land: a height field, coloured in moonlight: wet sand at the sea, dark grass, the paler meadow, grey rock up high.
  const size = 640, n = 160;
  const field = new THREE.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2).translate(ISLE.centre.x, 0, ISLE.centre.z);
  const pos = field.attributes.position, colors = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(0x8d8a7c), grass = new THREE.Color(0x2f4a3e), meadow = new THREE.Color(0x5b7d5a);
  const rock = new THREE.Color(0x5a5866), floor = new THREE.Color(0x1d2c45), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), { h } = isleHeight(x, z);
    pos.setY(i, SEA + h);
    if (h < 0) c.copy(floor).lerp(sand, Math.max(0, 1 + h / 2));
    else if (h < 1.6) c.copy(sand);
    else {
      c.copy(grass).lerp(sand, smooth(3, 1.6, h));
      c.lerp(meadow, bump(x, z, ISLE.meadow, 55) * .9);
      c.lerp(rock, smooth(16, 40, h));
    }
    colors.set([c.r, c.g, c.b], i * 3);
  }
  field.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  field.computeVertexNormals();
  const ground = new THREE.Mesh(field, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  // The sea round it, with the moon's sheen on it from the scene's light.
  const sea = new THREE.Mesh(new THREE.CircleGeometry(6000, 64).rotateX(-Math.PI / 2),
    new THREE.MeshPhongMaterial({ color: 0x1b2d4c, specular: 0x8899bb, shininess: 40 }));
  sea.position.set(ISLE.centre.x, SEA, ISLE.centre.z);
  // The forest: dark cones on the western hills.
  const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(6, 20, 6), new THREE.MeshLambertMaterial({ color: 0x17301f, flatShading: true }), 150);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 150; i++) {
    const a = i * 2.399, r = 6 + Math.sqrt(i) * 6.4, x = ISLE.forest.x + Math.cos(a) * r, z = ISLE.forest.z + Math.sin(a) * r * .85;
    const s = .7 + .5 * ((i * 37) % 11) / 11;
    m.makeScale(s, s, s).setPosition(x, SEA + isleHeight(x, z).h + 8 * s, z);
    cones.setMatrixAt(i, m);
  }
  // The round hole through the peak, on its north face toward the temple.
  const hx = ISLE.mountain.x, hz = ISLE.mountain.z - 24;
  const hole = new THREE.Mesh(new THREE.TorusGeometry(10, 4.5, 8, 18), new THREE.MeshLambertMaterial({ color: 0x24222c, flatShading: true }));
  hole.position.set(hx, SEA + isleHeight(hx, hz).h + 2, hz);
  group.add(sea, ground, cones, hole);
  group.visible = false;
  return { group };
}
