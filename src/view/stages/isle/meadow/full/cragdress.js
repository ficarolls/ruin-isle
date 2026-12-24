// What the painting puts on the crag besides the rock: the bowl's broken ring wall, low broken stones along the way's
// outer side where it falls away deep, a few crooked pines on the shelves, and mist where the falls meet the sea.
// Each kind is one draw (instanced, or merged), so the phone pays four draws for all of it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOWL, FALL, RAMPS, RESTS, crag } from '../../../../../levels/isle/meadow/crag.js';
import { makeRandom } from './grass.js';
import { SHORE } from './cragshore.js';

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
  // Crooked pines on the shelves, as the painting has them: a leaning, bent trunk and three or four flat clouds of
  // needles held out to the side, one merged shape for all.
  const bend = new THREE.CatmullRomCurve3([[0, 0, 0], [.25, 1.3, .05], [.15, 2.4, -.1], [.75, 3.3, .1], [1.3, 3.8, .05]].map(p => new THREE.Vector3(...p)));
  const trunk = new THREE.TubeGeometry(bend, 10, .14, 6).toNonIndexed();
  const clouds = [[1.4, 3.9, .1, 1.5], [.2, 3.1, -.3, 1.1], [.9, 2.6, .5, .9], [1.9, 3.5, -.4, .8]].map(([x, y, z, r]) => {
    const g = new THREE.IcosahedronGeometry(r, 1).scale(1.25, .38, 1.05).translate(x, y, z).toNonIndexed(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin(p.getX(i) * 3.1 + p.getZ(i) * 2.3) * .06);
    g.computeVertexNormals();
    return g;
  });
  for (const g of [trunk, ...clouds]) g.deleteAttribute('uv');
  const pine = mergeGeometries([trunk, ...clouds]);
  const shades = new Float32Array(pine.attributes.position.count);
  shades.fill(1, trunk.attributes.position.count);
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
  // Bushes on the shelves beside the way, on its inner side where the rock stands level with it: low, round, no shadow.
  const bushAt = [];
  for (const r of RAMPS) {
    if (r.half < 1) continue;
    for (let i = 1; i < r.points.length; i += 2) {
      const [ax, az] = r.points[i - 1], [bx, bz, by] = r.points[i], l = Math.hypot(bx - ax, bz - az) || 1;
      for (const side of [1, -1]) {
        const x = bx - (bz - az) / l * side * (r.half + .9), z = bz + (bx - ax) / l * side * (r.half + .9), y = crag(x, z);
        if (y !== null && Math.abs(y - by) < .5 && random() > .35) bushAt.push([x, y, z]);
      }
    }
  }
  const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), toon({
    key: 'crag-bush', albedo: 'diffuseColor.rgb = mix(vec3(.07, .15, .05), vec3(.17, .29, .09), vnoise(vAt.xz * 1.7 + vAt.y) * .7 + n.y * .3);'
  }), bushAt.length);
  bushAt.forEach(([x, y, z], k) => { const s = .5 + random() * .45; place(bushes, k, x, y + s * .3, z, s * 1.3, s * .7, s * 1.1, random() * 6.3); });
  bushes.castShadow = false; bushes.receiveShadow = true;
  bushes.name = 'crag-bushes';
  // Mist where the falls meet the water and along the rock's waterline: soft puffs that always face the eye, drifting,
  // all of it one draw.
  const feet = [[FALL.x, FALL.z, 2.6, 6], [-101.5, 3.1, 3.2, 7], ...SHORE.map(([x, z]) => [x, z, 1.6, 2])];
  const at = [], corner = [], size = [];
  for (const [x, z, r, many] of feet) for (let i = 0; i < many; i++) {
    const a = random() * 6.3, d = random() * r, c = [x + Math.cos(a) * d, .6 + random() * r * .6, z + Math.sin(a) * d], s = r * (.8 + random() * .7);
    for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(...c); corner.push(cx, cy); size.push(s); }
  }
  const index = [];
  for (let i = 0; i < at.length / 12; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  const puffs = new THREE.BufferGeometry();
  puffs.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  puffs.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2));
  puffs.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  puffs.setIndex(index);
  const mist = new THREE.Mesh(puffs, new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
uniform float uTime; attribute vec2 aCorner; attribute float aSize; varying vec2 vC; varying float vSeed;
void main() {
  vC = aCorner; vSeed = position.x * .37 + position.z * .91;
  vec3 c = position + vec3(sin(uTime * .3 + vSeed) * .6, .25 * sin(uTime * .21 + vSeed * 2.), cos(uTime * .27 + vSeed) * .6);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 p = c + (right * aCorner.x + up * aCorner.y * .6) * aSize;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`
uniform float uTime; varying vec2 vC; varying float vSeed;
void main() {
  float r = dot(vC, vC);
  float a = smoothstep(1., .15, r) * (.16 + .06 * sin(uTime * .5 + vSeed));
  gl_FragColor = vec4(vec3(.86, .9, .96), a);
}`
  }));
  mist.frustumCulled = false;
  mist.renderOrder = 4;
  mist.name = 'crag-mist';
  group.add(stones, pines, bushes, mist);
  return { group };
}
