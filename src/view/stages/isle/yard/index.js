// The yard's pictures: its grey shapes, the pool's face, the moving platforms, and the vista from the tower's top.
import * as THREE from 'three';
import { GROUND, HEARTH, POOL, TOWER, moving, movingAt } from '../../../../levels/isle/yard/land.js';
import { emptyHearth } from '../hearth/index.js';
import { shapeGeometry } from '../shapes.js';
import { SHAPES } from './shapes.js';

export const yardView = {
  name: 'yard', shapes: SHAPES, grid: true,
  // Shots of the lab's look: where the eye stands, where it looks, the lens, and how the run is set.
  shots: [
    { at: [-46, 34, 52], to: [4, 4, -10], lens: 46 },
    { at: [12, 58, 30], to: [0, 30, -120], lens: 50, setup: run => Object.assign(run.hero, { x: 0, z: -60, y: 40, py: 40, air: 1, cloak: 20 }) }
  ],
  /** On top of the tower the eye stands back and looks north, to the Hearth over the sea. */
  vista(run) {
    const h = run.hero;
    return !h.air && Math.abs(h.x - TOWER.x) < TOWER.half + .5 && Math.abs(h.z - TOWER.z) < TOWER.half + 4 && h.y > TOWER.top - 1
      ? { aim: Math.PI } : null;
  },
  build({ toon, tinted, tints }) {
    const group = new THREE.Group();
    // The pool's face and the moving platforms: the same in both pictures.
    const water = new THREE.Mesh(new THREE.PlaneGeometry(POOL.x1 - POOL.x0, POOL.z1 - POOL.z0).rotateX(-Math.PI / 2)
      .translate((POOL.x0 + POOL.x1) / 2, POOL.water, (POOL.z0 + POOL.z1) / 2),
    toon({ key: 'isle-pool', transparent: true, albedo: 'diffuseColor.rgb = vec3(.30, .52, .62); diffuseColor.a = .72;' }));
    water.renderOrder = 2;
    group.add(water);
    const lifts = moving(0).map(p => {
      const mesh = new THREE.Mesh(shapeGeometry({ role: 'lift', x0: -.5, x1: .5, y0: -1, y1: 0, z0: -.5, z1: .5 }, tints), tinted('isle-lift'));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.id = p.id;
      group.add(mesh);
      return mesh;
    });
    const place = (mesh, p) => {
      mesh.position.set((p.x0 + p.x1) / 2, p.top, (p.z0 + p.z1) / 2);
      mesh.scale.set(p.x1 - p.x0, Math.max(.05, p.top - p.low), p.z1 - p.z0);
    };
    moving(0).forEach((p, i) => place(lifts[i], p));
    return {
      group,
      update(run, { mix }) {
        // Platforms where they are in this very picture, between two ticks.
        const t = run.tick - 1 + (mix ?? 1);
        movingAt(t).forEach((p, i) => place(lifts[i], p));
      }
    };
  }
};

/** The yard's own empty Hearth, which never changes. */
export const yardHearthView = emptyHearth(HEARTH, GROUND);
