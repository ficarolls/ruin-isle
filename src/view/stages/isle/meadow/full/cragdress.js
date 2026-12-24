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
  const edges = deepEdges(1.2, 1.9).filter(() => random() > .28);
  const stones = new THREE.InstancedMesh(roughStone(random), stoneMaterial, ring.length + edges.length);
  ring.forEach((i, k) => {
    const a = i / 18 * Math.PI * 2, r = 4.4;
    place(stones, k, BOWL.x + Math.cos(a) * r, BOWL.y + .25, BOWL.z + Math.sin(a) * r, 1.1 + random() * .4, .5 + random() * .9, .55, -a, (random() - .5) * .15);
  });
  edges.forEach((p, k) => place(stones, ring.length + k, p.x, p.y + .15, p.z, .7 + random() * .5, .35 + random() * .45, .45, Math.atan2(p.nx, p.nz), (random() - .5) * .25));
  stones.castShadow = false; stones.receiveShadow = true;
  stones.name = 'crag-stones';
  // Crooked pines on the shelves, as the painting has them: a leaning, bent trunk and three or four flat clouds of
  // needles held out to the side, one merged shape for all.
  const bend = new THREE.CatmullRomCurve3([[0, 0, 0], [.25, 1.3, .05], [.15, 2.4, -.1], [.75, 3.3, .1], [1.3, 3.8, .05]].map(p => new THREE.Vector3(...p)));
  const trunk = new THREE.TubeGeometry(bend, 10, .14, 6).toNonIndexed();
  // The crown: pads of needles in clumps held out sideways at a few heights, rounded, as the painting draws them.
  const clouds = [[1.3, 3.95, .1, 1.05], [2.0, 3.75, -.5, .8], [1.6, 3.6, .7, .75], [.5, 3.45, -.4, .8], [.7, 2.7, .55, .7], [2.3, 3.25, .3, .55]]
    .map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 2).scale(1.35, .42, 1.15).translate(x, y, z));
  for (const g of clouds) g.computeVertexNormals();
  const trunkN = trunk;
  for (const g of [trunkN, ...clouds]) g.deleteAttribute('uv');
  const pine = mergeGeometries([trunkN, ...clouds.map(g => g.toNonIndexed())]);
  const shades = new Float32Array(pine.attributes.position.count);
  shades.fill(1, trunk.attributes.position.count);
  pine.setAttribute('aCrown', new THREE.BufferAttribute(shades, 1));
  const spots = [];
  for (const s of RESTS) for (let k = 0; k < (s.name === 'high' ? 2 : 1); k++) {
    const a = random() * Math.PI * 2, r = 3.5 + random() * 2;
    const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r, y = crag(x, z);
    // none on the bowl's top: the bowl is what one sees there
    if (y !== null && Math.abs(y - s.y) < .6 && Math.hypot(x - BOWL.x, z - BOWL.z) > 9) spots.push([x, y, z]);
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
  // The way's paving: pale flat stones laid along every ramp but the grotto's, a step's edge every 0.9 m where it climbs,
  // and the bowl's paved round. One draw, lighter than the rock, so the eye follows the way from the meadow to the bowl.
  const pave = [], shade = [];
  const quad = (a, b, c, d, t) => { pave.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) shade.push(t); };
  for (const r of RAMPS) {
    if (r.half < 1) continue;
    for (let i = 1; i < r.points.length; i++) {
      const [ax, az, ay] = r.points[i - 1], [bx, bz, by] = r.points[i], l = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / l * (r.half - .2), nz = (bx - ax) / l * (r.half - .2), steps = Math.max(1, Math.round(l / .9));
      const climbs = Math.abs(by - ay) / l > .12;
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps, x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
        const y0 = ay + (by - ay) * t0 + .05, y1 = climbs ? y0 : ay + (by - ay) * t1 + .05, tone = .85 + random() * .3;
        quad([x0 - nx, y0, z0 - nz], [x1 - nx, y1, z1 - nz], [x1 + nx, y1, z1 + nz], [x0 + nx, y0, z0 + nz], tone);
        if (climbs) { const yn = ay + (by - ay) * t1 + .05; quad([x1 - nx, y1, z1 - nz], [x1 - nx, yn, z1 - nz], [x1 + nx, yn, z1 + nz], [x1 + nx, y1, z1 + nz], tone * .7); }
      }
    }
  }
  for (let i = 0; i < 20; i++) {
    const a0 = i / 20 * Math.PI * 2, a1 = (i + 1) / 20 * Math.PI * 2, y = BOWL.y + .04, R = 4.3;
    quad([BOWL.x, y, BOWL.z], [BOWL.x, y, BOWL.z], [BOWL.x + Math.cos(a1) * R, y, BOWL.z + Math.sin(a1) * R], [BOWL.x + Math.cos(a0) * R, y, BOWL.z + Math.sin(a0) * R], .9 + random() * .2);
  }
  const paving = new THREE.BufferGeometry();
  paving.setAttribute('position', new THREE.Float32BufferAttribute(pave, 3));
  paving.setAttribute('aTone', new THREE.Float32BufferAttribute(shade, 1));
  paving.computeVertexNormals();
  const way = new THREE.Mesh(paving, toon({ key: 'crag-paving', side: THREE.DoubleSide, vertexHead: 'attribute float aTone;', head: 'varying float vTone;\n', vertex: 'vTone = aTone;',
    albedo: 'float joint = smoothstep(.06, 0., abs(fract(vAt.x * .7 + vAt.z * .45) - .5) - .44) + smoothstep(.06, 0., abs(fract(vAt.z * .8 - vAt.x * .3) - .5) - .45); diffuseColor.rgb = vec3(.62, .60, .63) * vTone * (1. - .35 * min(1., joint)) * (.9 + .2 * vnoise(vAt.xz * 2.));' }));
  way.receiveShadow = true;
  way.name = 'crag-paving';
  group.add(stones, pines, bushes, mist, way);
  return { group };
}
