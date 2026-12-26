import * as THREE from 'three';
import { GROUND, HEARTH } from '../../../../levels/isle/hearth/base.js';

const SPAN = 60, SIZE = 256, X0 = HEARTH.x - SPAN / 2, Z0 = HEARTH.z - SPAN / 2;
export const poolUniforms = () => ({ uLook: { value: 0 }, uPoolMap: { value: null } });
export const POOL_HEAD = 'uniform float uLook; uniform sampler2D uPoolMap;\n';
export const POOL_LIGHT = /* glsl */`
vec2 poolUv = (vAt.xz - vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)})) / ${SPAN.toFixed(1)};
if (uLook > .5 && n.y > .28 && vAt.y < ${(GROUND + 3.3).toFixed(1)}
    && all(greaterThan(poolUv, vec2(0.))) && all(lessThan(poolUv, vec2(1.)))) {
  vec3 pools = texture2D(uPoolMap, poolUv).rgb;
  float pool = min(1., dot(pools, step(vec3(.5, 1.5, 2.5), vec3(uLook))));
  pool *= smoothstep(.28, .91, n.y)
    * (1. - smoothstep(${(GROUND + 1.8).toFixed(1)}, ${(GROUND + 3.3).toFixed(1)}, vAt.y));
  outgoingLight += (diffuseColor.rgb + .04) * vec3(1.45, .62, .19) * pool * (.1 + .91 * (uNightGlow - 1.));
}
`;

// A window's two swatches and a lantern's four faces each describe just one source. Group their triangles in
// world space using window or lantern size. Look3 marks the emissive lantern glass in the green vertex channel.
function emitters(geometry, lantern) {
  const { position, normal, color } = geometry.attributes, index = geometry.index;
  const clusters = [], p = new THREE.Vector3(), center = new THREE.Vector3(), face = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i);
    if (lantern && color.getY(first) > .1) continue;
    center.set(0, 0, 0);
    for (let corner = 0; corner < 3; corner++) center.add(p.fromBufferAttribute(position, index.getX(i + corner)));
    center.multiplyScalar(1 / 3);
    face.fromBufferAttribute(normal, first);
    const nearby = clusters.find(c => c.at.distanceToSquared(center) < (lantern ? .45 : .78) ** 2);
    if (nearby) {
      nearby.at.lerp(center, 1 / ++nearby.count);
      nearby.face.add(face);
    } else clusters.push({ at: center.clone(), face: face.clone(), count: 1 });
  }
  return clusters;
}

/** The pools use an RGB map in world x/z. Each channel adds the pools that wake at that look, with no extra meshes. */
export function makePoolMap(windows, lanterns) {
  const data = new Uint8Array(SIZE * SIZE * 4), m = SIZE / SPAN;
  function stamp(x, z, fx, fz, width, reach, strength, rank) {
    const r = Math.max(width, reach), col = (x - X0) * m, row = (z - Z0) * m;
    const first = center => Math.max(0, Math.floor(center - r * m));
    const last = center => Math.min(SIZE - 1, Math.ceil(center + r * m));
    for (let j = first(row); j <= last(row); j++) for (let i = first(col); i <= last(col); i++) {
      const dx = (i + .5 - col) / m, dz = (j + .5 - row) / m;
      const d = ((dx * fx + dz * fz) / reach) ** 2 + ((dz * fx - dx * fz) / width) ** 2;
      if (d >= 1) continue;
      const k = (j * SIZE + i) * 4 + rank - 1;
      data[k] = Math.min(255, data[k] + Math.round(255 * strength * (1 - d) ** 2));
    }
  }
  for (const { geometry, look } of windows) {
    for (const { at, face } of emitters(geometry, false)) {
      face.y = 0;
      face.normalize();
      const high = Math.max(0, at.y - GROUND - 2), offset = 2.35 + Math.min(1, high * .2);
      stamp(at.x + face.x * offset, at.z + face.z * offset, face.x, face.z, 1.55 + high * .10, offset,
        .81 / (1 + high * .18), look);
    }
  }
  for (const { at } of emitters(lanterns, true)) stamp(at.x, at.z, 1, 0, 2.25, 2.25, .83, 3);
  const map = new THREE.DataTexture(data, SIZE, SIZE);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
