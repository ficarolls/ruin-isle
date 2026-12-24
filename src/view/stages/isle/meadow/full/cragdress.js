// What the painting puts on the crag besides the rock: the bowl's broken ring wall, low broken stones along the way's
// outer side where it falls away deep, a few crooked pines on the shelves, and mist where the falls meet the sea.
// Each kind is one draw (instanced, or merged), so the phone pays four draws for all of it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOWL, RAMPS, RESTS, crag } from '../../../../../levels/isle/meadow/crag.js';
import { makeRandom } from './grass.js';

/** A rough stone: a box with its corners pulled in, a little uneven. */
function roughStone(random) {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), corner = Math.abs(x) + Math.abs(y) + Math.abs(z);
    const k = corner > 1.2 ? .78 : 1;
    p.setXYZ(i, x * k * (1 + (random() - .5) * .12), y * k, z * k * (1 + (random() - .5) * .12));
  }
  g.computeVertexNormals();
  return g;
}

/** Where the way's outer side drops more than `deep` metres: the places one could fall to one's death. */
function deepEdges(deep = 6, every = 2.4) {
  const out = [];
  for (const r of RAMPS) {
    if (r.half < 1) continue;   // the grotto's way at the sea
    let carry = 0;
    for (let i = 1; i < r.points.length; i++) {
      const [ax, az, ay] = r.points[i - 1], [bx, bz, by] = r.points[i], l = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / l, nz = (bx - ax) / l;
      for (let s = carry; s < l; s += every) {
        const t = s / l, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t;
        for (const side of [1, -1]) {
          const ex = x + nx * side * (r.half + .9), ez = z + nz * side * (r.half + .9), below = crag(ex, ez);
          if (below === null || below < y - deep) out.push({ x: x + nx * side * (r.half - .15), z: z + nz * side * (r.half - .15), y, nx: nx * side, nz: nz * side });
        }
      }
      carry = (carry + every - (l % every)) % every;
    }
  }
  return out;
}

export function makeCragDress(stoneMaterial, toon, shared) {
  const group = new THREE.Group(), random = makeRandom(4021), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const place = (mesh, i, x, y, z, sx, sy, sz, yaw, tilt = 0) => {
    q.setFromEuler(e.set(tilt, yaw, tilt * .6));
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz)));
  };
  // The bowl's ring wall: broken, a few stones missing, the rest of uneven height.
  const ring = [];
  for (let i = 0; i < 18; i++) if (random() > .22) ring.push(i);
  const edges = deepEdges().filter(() => random() > .3);
  const stones = new THREE.InstancedMesh(roughStone(random), stoneMaterial, ring.length + edges.length);
  ring.forEach((i, k) => {
    const a = i / 18 * Math.PI * 2, r = 3.7;
    place(stones, k, BOWL.x + Math.cos(a) * r, BOWL.y + .25, BOWL.z + Math.sin(a) * r, 1.1 + random() * .4, .5 + random() * .9, .55, -a, (random() - .5) * .15);
  });
  edges.forEach((p, k) => place(stones, ring.length + k, p.x, p.y + .15, p.z, .7 + random() * .5, .35 + random() * .45, .45, Math.atan2(p.nx, p.nz), (random() - .5) * .25));
  stones.castShadow = false; stones.receiveShadow = true;
  stones.name = 'crag-stones';
  // Crooked pines on the shelves: a leaning trunk and three flat crowns, one merged shape, many places.
  const trunk = new THREE.CylinderGeometry(.09, .22, 3.4, 6).translate(0, 1.7, 0).rotateZ(.25);
  const crowns = [[1.9, .5, 2.9], [1.4, .45, 3.5], [.9, .4, 4.0]].map(([r, h, y], i) => new THREE.CylinderGeometry(r * .7, r, h, 7).translate(.55 + i * .18, y, 0));
  const pine = mergeGeometries([trunk.toNonIndexed(), ...crowns.map(c => c.toNonIndexed())]);
  const shades = new Float32Array(pine.attributes.position.count);
  shades.fill(1, trunk.toNonIndexed().attributes.position.count);
  pine.setAttribute('aCrown', new THREE.BufferAttribute(shades, 1));
  const spots = [];
  for (const s of RESTS) for (let k = 0; k < (s.name === 'high' ? 2 : 1); k++) {
    const a = random() * Math.PI * 2, r = 3.5 + random() * 2;
    const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r, y = crag(x, z);
    if (y !== null && Math.abs(y - s.y) < .6) spots.push([x, y, z]);
  }
  const pines = new THREE.InstancedMesh(pine, toon({
    key: 'crag-pine', vertexHead: 'attribute float aCrown;', head: 'varying float vCrown;\n', vertex: 'vCrown = aCrown;',
    albedo: 'diffuseColor.rgb = mix(vec3(.24, .17, .12), mix(vec3(.08, .16, .07), vec3(.16, .27, .10), vnoise(vAt.xz * 2.)), vCrown);'
  }), spots.length);
  spots.forEach(([x, y, z], k) => { const s = .9 + random() * .5; place(pines, k, x, y - .1, z, s, s, s, random() * Math.PI * 2); });
  pines.castShadow = true;
  pines.name = 'crag-pines';
  group.add(stones, pines);
  return { group };
}
