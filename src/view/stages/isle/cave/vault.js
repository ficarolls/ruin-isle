// The hanging teeth and their warning: first the dust, then the weight. One draw for all the falling pieces.
import * as THREE from 'three';
import { HALL } from '../../../../levels/isle/cave/land.js';
import { ICE, LAST, WARN } from '../../../../levels/isle/cave/vault.js';

export function vaultPicture() {
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial(), 160);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const bit = new THREE.Object3D(), colour = new THREE.Color();
  function piece(x, y, z, r, h, twist, tone) {
    bit.position.set(x, y, z);
    bit.scale.set(r, h, r);
    bit.rotation.set(.08 * Math.cos(twist), twist, .14 * Math.sin(twist));
    bit.updateMatrix();
    mesh.setMatrixAt(mesh.count, bit.matrix);
    mesh.setColorAt(mesh.count++, colour.setHex(tone));
  }
  // Slender blue points well below the ceiling, trembling over the matching bell.
  function teeth(b, t) {
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, d = i ? 1 + .14 * i : 0;
      const h = 2.5 - i * .21, y = 9 - 8 * t ** 4;
      const shake = t * Math.sin(t * 55 + i) * .18;
      piece(b.x + Math.sin(a) * d + shake, HALL.y + y + i * .25, b.z + Math.cos(a) * d, .35, h, a, i % 2 ? 0x8faaf5 : 0xd4faff);
    }
  }
  function rain(m, t) {
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4, d = m.r * Math.sqrt(i / 15), k = (t * 2 + i * .37) % 1;
      const r = (.035 + .09 * k) * (1 + t * .5);
      piece(m.x + Math.sin(a) * d, HALL.y + 7 * (1 - k * k), m.z + Math.cos(a) * d, r, r * 2.3, a, 0xbfa7ff);
    }
  }
  // The prop rises in broken courses. Warm seams widen after the first hit.
  const courses = new THREE.InstancedMesh(new THREE.CylinderGeometry(.93, 1, 1, 9), new THREE.MeshBasicMaterial(), 20);
  courses.frustumCulled = false;
  const group = new THREE.Group();
  group.add(mesh, courses);
  function column(run, v) {
    const fall = v.loose.find(m => m.what === 'column');
    courses.visible = v.standing || !!fall;
    if (!courses.visible) return;
    const t = fall ? (run.tick - fall.at) / WARN : 0;
    const angle = t ** 2 * Math.PI / 2;
    const k = Math.min(1, (run.tick - v.fissure) / 36);
    courses.position.set(LAST.x, HALL.y, LAST.z);
    courses.rotation.order = 'YXZ';
    courses.rotation.set(angle, fall ? Math.atan2(fall.fx, fall.fz) : 0, 0);
    for (let i = 0; i < 10; i++) {
      const y = i * 1.4;
      bit.position.set(0, (y + .7) * k, 0);
      bit.rotation.set(.03 * Math.cos(i), i * .4, .04 * Math.sin(i * 7));
      bit.scale.set(.7, 1.39 * k, .7);
      bit.updateMatrix();
      courses.setMatrixAt(2 * i, bit.matrix);
      courses.setColorAt(2 * i, colour.setHex(i % 2 ? 0x534e68 : 0x645d72));
      bit.position.y = y * k;
      bit.scale.set(.72, v.hits ? .14 : .045, .72);
      bit.updateMatrix();
      courses.setMatrixAt(2 * i + 1, bit.matrix);
      courses.setColorAt(2 * i + 1, colour.setRGB(2, 1.3, .41));
    }
    courses.instanceMatrix.needsUpdate = courses.instanceColor.needsUpdate = true;
  }

  function update(run, indoor) {
    const v = run.story?.vault;
    mesh.count = 0;
    group.visible = !!(indoor && v && (v.anger || run.story.listener?.reached || v.down));
    if (!group.visible) return;
    // A rush of gold dust hangs at her shoulder height on the way to the last prop.
    if (v.end?.start && !v.down) {
      const { rush } = v.end;
      for (let j = 1; j < rush.length; j++) {
        const a = rush[j - 1], b = rush[j];
        for (let i = 0; i < 22; i++) {
          const u = (i / 22 + run.tick / 26) % 1;
          piece(a.x + (b.x - a.x) * u, HALL.y + 2 + .22 * Math.sin(i * 11),
            a.z + (b.z - a.z) * u, .07, .14, i, 0xffde93);
        }
      }
    }
    column(run, v);
    if (!v.down) for (const b of ICE) if (!v.spent.includes(b.id)) teeth(b, 0);
    for (const m of v.loose) {
      const t = (run.tick - m.at) / WARN;
      if (m.what === 'column') {
        // Glowing chips from the breaking joints lead the lean of the column.
        for (let i = 0; i < 21; i++) {
          const u = (i + .5) / 21, dy = u * m.length, angle = Math.min(1, t + .22) ** 2 * Math.PI / 2;
          const d = Math.sin(angle) * dy, side = Math.cos(i * 13) * .8;
          piece(m.x + m.fx * d + m.fz * side, HALL.y + .6 + dy * Math.cos(angle),
            m.z + m.fz * d - m.fx * side, .085, .18, i + t * 8, 0xffb759);
        }
        continue;
      }
      if (m.what === 'ice') teeth(m, t);
      else piece(m.x, HALL.y + 10 - 9 * t ** 3, m.z, .9, .8, t * 3, 0x988aa9);
      rain(m, t);
    }
    const listener = run.enemies.find(e => e.guard === 'listener');
    if (listener?.move === 'shards') for (const m of run.marks) {
      if (m.cast !== listener.cast) continue;
      const t = m.t / m.total;
      piece(m.x, HALL.y + 7 - 6 * t ** 4, m.z, .27, 1, t * 7, 0xe6abff);
      rain(m, t);
    }
    // Rubble falls outwards around the clear centre of the shaft.
    const age = run.tick - v.opened;
    if (age >= 0 && age < 150) for (let i = 0; i < 42; i++) {
      const t = Math.max(0, (age - i) / 100), a = i * 2.4, r = 5 + (2 + i % 6) * t;
      if (t < 1) piece(HALL.x + r * Math.cos(a), HALL.vault - 30 * t * t, HALL.z + r * Math.sin(a), .3 + .12 * (i % 5), .7, t * 11 + a, 0x8b879c);
    }
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  return { group, update };
}
