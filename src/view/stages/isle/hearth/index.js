// The Hearth's pictures, for now: its disc of ground and the ring of its camp fire, so its warm air has a source.
import * as THREE from 'three';
import { GROUND, HEARTH } from '../../../../levels/isle/hearth/land.js';
import { BASE } from '../shapes.js';
import { bodyField, village } from '../far/models.js';
import { body } from '../../../../levels/isle/body.js';

/** The picture of an empty Hearth at `HEARTH`, its ground `GROUND` high: the isle's, and the lab yard's own. */
export const emptyHearth = (HEARTH, GROUND) => ({
  name: 'hearth', grid: true,
  shapes: [{ role: 'ground', disc: { x: HEARTH.x, z: HEARTH.z, r: HEARTH.r }, y0: BASE, y1: GROUND }],
  build({ toon }) {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, .35, 8, 24).rotateX(Math.PI / 2).translate(HEARTH.fire.x, GROUND + .2, HEARTH.fire.z),
      toon({ key: 'isle-ring', albedo: 'diffuseColor.rgb = vec3(.36, .35, .37) * (.8 + .3 * vnoise(vAt.xz * 4.));' }));
    ring.castShadow = true;
    const embers = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24).rotateX(-Math.PI / 2).translate(HEARTH.fire.x, GROUND + .08, HEARTH.fire.z),
      toon({ key: 'isle-embers', albedo: 'diffuseColor.rgb = vec3(.1); glow = vec3(1.6, .82, .32) * (.55 + .45 * vnoise(vAt.xz * 3. + uTime * 1.7));' }));
    group.add(ring, embers);
    return { group };
  }
});

// The isle's Hearth, until its own lane builds it: the empty disc, and its village as one sees it from the meadow.
const empty = emptyHearth(HEARTH, GROUND);
export const hearthView = {
  ...empty,
  // The plain land of the whole isle north of the meadow, one mass, and the village on its plateau.
  shapes: () => [{ role: 'ground', geometry: bodyField(body) }, { role: 'ground', geometry: village(HEARTH.x, HEARTH.z, HEARTH.r) }]
};
