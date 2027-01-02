// One solid at the meadow's fire, only on the final approach and the way out.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOWL, parapet } from '../../../levels/isle/meadow/crag.js';
import { bowlLathe, bowlStep } from '../isle/meadow/bowl-shapes.js';

function stones() {
  const parts = [];
  function add(g, tint) {
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set(tint, i * 3);
    g.deleteAttribute('uv');
    g.setAttribute('_tint', new THREE.BufferAttribute(a, 3));
    parts.push(g);
  }
  const grey = [.29, .26, .28], pale = [.44, .38, .33];
  add(bowlStep(0), grey); // exact floor of the free spawn, not the decorative lip
  const bowl = bowlLathe();
  add(bowl, pale);
  const colour = bowl.attributes._tint;
  for (let i = 0; i < colour.count; i++) {
    const row = i % bowl.parameters.points.length;
    if (row === 2 || row === 3) colour.setXYZ(i, .19, .16, .17);
    if (row >= 8) colour.setXYZ(i, .08, .04, .03);
  }

  // Bridge the octagonal step to the outer paving without another top
  // across the spawn. The inner boundary follows the eight straight edges.
  const apron = new THREE.RingGeometry(2.9, 3.56, 24).rotateX(-Math.PI / 2);
  const v = apron.attributes.position;
  for (let i = 0; i < 24; i++) {
    if (i % 3 === 0) continue;
    const j = i - i % 3, t = (i - j) / 3;
    v.setXYZ(i, v.getX(j) * (1 - t) + v.getX(j + 3) * t, 0, v.getZ(j) * (1 - t) + v.getZ(j + 3) * t);
  }
  add(apron, [.38, .34, .31]);
  // Same outer course as full/cragdress. The deeper bed carries the parapet.
  const r = .9 + 3 * 1.05, n = Math.round(r * 6.283 / 1.1);
  for (let i = 0; i < n; i++) {
    const a = (i + 1.5) * 2 * Math.PI / n;
    const block = new THREE.BoxGeometry(1, .24, .94)
      .rotateY(Math.PI / 2 - a).translate(r * Math.cos(a), -.12, r * Math.sin(a));
    add(block, i % 3 ? [.35, .32, .30] : pale);
  }
  for (let i = 0; i < 22; i++) {
    const a = i * 2 * Math.PI / 22;
    add(new THREE.BoxGeometry(1.25, .58, .7)
      .rotateY(Math.PI / 2 - a).translate(4.45 * Math.cos(a), -.5, 4.45 * Math.sin(a)), grey);
  }
  for (const p of parapet()) {
    // Keep the top of each solid and fill the 10 cm below the full picture's lip.
    const h = p.tall + .1;
    add(new THREE.BoxGeometry(.95, h, .5).rotateY(Math.PI / 2 - p.a)
      .translate(p.x - BOWL.x, h / 2, p.z - BOWL.z), grey);
  }
  // Light in the seams, darker crust on the outer coals. The broken
  // crown overlaps the foot of the column without another fire or draw.
  add(new THREE.CylinderGeometry(1.43, 1.57, .25, 12).translate(0, 1.31, 0), [3, .42, .04]);
  const core = [6, 2.4, .29], hot = [2.1, .32, .025], crust = [.14, .035, .025];
  function coal(x, z, rx, rz, top, angle, tint) {
    const g = new THREE.IcosahedronGeometry(1).rotateZ(angle * .7).rotateY(angle);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    const sy = (top - 1.27) / (max.y - min.y), lift = top - max.y * sy;
    g.scale(rx, sy, rz).translate(x, lift, z);
    // Preserve flat facet normals when joining with the indexed masonry.
    g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    add(g, tint);
  }
  coal(-.11, .06, .59, .51, 2.185, .43, core);
  coal(.55, -.24, .49, .34, 1.92, -.29, hot);
  coal(.21, .74, .38, .49, 1.87, .74, hot);
  coal(-.69, -.48, .52, .41, 1.81, 1.3, hot);
  coal(-.85, .49, .29, .55, 1.7, -.68, crust);
  coal(-.34, .88, .44, .28, 1.62, 1.58, hot);
  coal(.89, .52, .43, .39, 1.7, .6, crust);
  coal(1.13, -.17, .24, .47, 1.65, -.37, hot);
  coal(.52, -.96, .59, .27, 1.58, 1.77, crust);
  coal(-.28, -1.13, .41, .31, 1.57, .36, hot);
  coal(-1.18, -.03, .34, .49, 1.61, .12, hot);
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return merged;
}

export function landing(home) {
  const plain = home.getObjectByName('plain-meadow');
  if (!plain) return null;
  // Same program and uniforms as the plain rock. Offset its coplanar
  // paving in depth only. Never edit the material shared by all parts.
  const source = plain.material, material = source.clone();
  // Material.copy skips both functions and serialises userData. The toon
  // hook closes over its original uniforms, so expose the same set here.
  material.onBeforeCompile = source.onBeforeCompile;
  material.customProgramCacheKey = source.customProgramCacheKey;
  material.userData.uniforms = source.userData.uniforms;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.polygonOffsetUnits = -1;
  const mesh = new THREE.Mesh(stones(), material);
  mesh.name = 'Meadow landing';
  mesh.position.set(BOWL.x, BOWL.y, BOWL.z);
  mesh.visible = false;
  mesh.receiveShadow = true;
  plain.add(mesh); // show(full) hides this exact parent in the same turn
  return {
    reset() { mesh.visible = false; },
    frame(run, end) {
      mesh.visible = run.level === 'isle' && !!run.lit?.includes('meadow') &&
        (end?.step === 'credits' ||
          (run.part === 'meadow' && run.tale?.over === true && run.stepName === 'free'));
    }
  };
}
