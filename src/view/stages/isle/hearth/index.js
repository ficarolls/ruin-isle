// The Hearth's pictures, for now: its disc of ground and the ring of its camp fire, so its warm air has a source.
import * as THREE from 'three';
import { GROUND, HEARTH } from '../../../../levels/isle/hearth/land.js';
import { BASE } from '../shapes.js';
import { makeBodyLand } from './land.js';
import { TOWER } from '../../../../levels/isle/hearth/village.js';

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

// The isle's Hearth asleep, as the first flight finds it: the body of the isle in the meadow's own ground (pale in
// the ash hour), and the sleeping village on its square. Its own lane wakes it.
// The village is public/hearth.glb (tools/hearth.py, from the rules' village.js): the square, the houses on their
// plinths, the tower, the cold fire place, the five grey people; its things of wood and clay are their own meshes
// (`breakable-<what>-<n>`), so the rules can make them break.
export const hearthView = {
  name: 'hearth',
  files: ['hearth'],
  shapes: [],
  build({ toon, cue }, files) {
    const group = new THREE.Group();
    const land = makeBodyLand(toon);
    group.add(land.group);
    files.hearth.scene.traverse(o => {
      // Its things that break are the rules' toys: the toys' picture draws them where they stand and as they fall.
      if (!o.isMesh || o.name === 'HearthPlain' || /^breakable-/.test(o.name) || /^breakable-/.test(o.parent?.name ?? '')) return;
      const mesh = new THREE.Mesh(o.geometry, toon({ key: 'hearth', map: o.material.map, color: 0xffffff }));
      o.updateWorldMatrix(true, false);
      mesh.matrix.copy(o.matrixWorld);
      mesh.matrixAutoUpdate = false;
      mesh.name = o.name;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    });
    // The bell in the wind, now and then, and gulls over the shore: sounds the picture asks for (kit.cue).
    let bellIn = 9, gullsIn = 14, seed = 3;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return {
      group,
      update(run, { dt, camera }) {
        if (camera && run.hero) land.update(camera.position, run.hero);
        if (!(dt > 0) || run.status !== 'play') return;
        if (run.part === 'hearth' && (bellIn -= dt) <= 0) { bellIn = 16 + next() * 12; cue?.({ type: 'bell', x: TOWER.x, z: TOWER.z }); }
        if ((run.part === 'hearth' || run.part === 'meadow') && (gullsIn -= dt) <= 0) {
          gullsIn = 22 + next() * 16;
          cue?.({ type: 'gulls', x: run.hero.x + (next() - .5) * 40, z: run.hero.z + (next() - .5) * 40 });
        }
      }
    };
  }
};
