// The forest's picture, step B (blocks): its true shapes in a few flat tones, read from the rules alone. The land as a
// grid of 2 m over its box, the giants' trunks and the Elder as plain columns with a disc of crown, the decks of the
// way above and the Elder's shelves, the brook's water, and Old Antler as a stand-in: his board where the rules have it,
// a body under it, his head and antlers, the torches, roots and bowl at their points. The full picture (traced from
// the concepts 05 and 06, modelled in Blender) replaces this in step C.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOUNDS, BROOK, EDGES, ELDER, FIXED, GIANTS, POOL, SHELVES, WATER, land } from '../../../../levels/isle/forest/land.js';
import { ROOTS, TORCHES, fromRoot, points } from '../../../../levels/isle/forest/antler.js';
import { sample } from '../../../../levels/isle/forest/antlerPath.js';

const STEP = 2;
const TONES = { ground: [.33, .36, .29], rock: [.3, .29, .3], trunk: [.33, .26, .21], crown: [.27, .36, .27], deck: [.45, .38, .3],
  water: [.2, .38, .42], board: [.36, .44, .27], body: [.36, .27, .2], antler: [.5, .4, .3], torch: [.52, .5, .46], root: [.32, .18, .34] };

/** A geometry tinted in one tone (the stage's plain material reads `_tint`). */
function tinted(g, tone) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, c = TONES[tone], tint = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) tint.set(c, i * 3);
  g.setAttribute('_tint', new THREE.BufferAttribute(tint, 3));
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', '_tint'].includes(name)) g.deleteAttribute(name);
  return g;
}

/** The forest's land: a grid over its box; cells with a corner over the sea or the pool are left out. */
function landGeometry() {
  const nx = Math.round((BOUNDS.x1 - BOUNDS.x0) / STEP), nz = Math.round((-160 - BOUNDS.z0) / STEP), row = nx + 1;
  const pos = [], index = [], ys = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = BOUNDS.x0 + i * STEP, z = BOUNDS.z0 + j * STEP, y = land(x, z);
    ys.push(y);
    pos.push(x, y ?? -7, z);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * row + i, k = [a, a + 1, a + row, a + row + 1];
    if (k.some(q => ys[q] === null)) continue;
    index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return tinted(g, 'ground');
}

function staticGeometry() {
  const parts = [landGeometry()];
  for (const [x, z, r] of GIANTS) {
    const y = land(x, z) ?? 14;
    parts.push(tinted(new THREE.CylinderGeometry(r * .8, r * 1.15, 34, 10).translate(x, y + 17, z), 'trunk'));
    parts.push(tinted(new THREE.SphereGeometry(r * 3.4, 10, 6).scale(1, .5, 1).translate(x, y + 36, z), 'crown'));
  }
  const ey = land(ELDER.x + ELDER.r + 2, ELDER.z) ?? 14;
  parts.push(tinted(new THREE.CylinderGeometry(ELDER.r * .7, ELDER.r * 1.15, 56 - ey, 18).translate(ELDER.x, (56 + ey) / 2, ELDER.z), 'trunk'));
  parts.push(tinted(new THREE.SphereGeometry(30, 16, 10).scale(1, .45, 1).translate(ELDER.x, 72, ELDER.z), 'crown'));
  for (const p of FIXED) {
    const w = p.x1 - p.x0, d = p.z1 - p.z0, h = Math.max(.3, p.top - (p.low ?? p.top - .6));
    parts.push(tinted(new THREE.BoxGeometry(w, h, d).translate((p.x0 + p.x1) / 2, p.top - h / 2, (p.z0 + p.z1) / 2), 'deck'));
  }
  for (const w of WATER) {
    parts.push(tinted(new THREE.PlaneGeometry(w.x1 - w.x0, w.z1 - w.z0).rotateX(-Math.PI / 2).translate((w.x0 + w.x1) / 2, w.y, (w.z0 + w.z1) / 2), 'water'));
  }
  // The pool reads deep: its water sits at the brook's, its sides dark rock down to the sea's floor.
  parts.push(tinted(new THREE.BoxGeometry(POOL.x1 - POOL.x0, BROOK.water + 7, POOL.z1 - POOL.z0).translate((POOL.x0 + POOL.x1) / 2, (BROOK.water - 7) / 2 - .05, (POOL.z0 + POOL.z1) / 2), 'rock'));
  void EDGES; void SHELVES;
  return mergeGeometries(parts);
}

/** Old Antler's stand-in: board, body, head, antlers, torches, roots and bowl, moved each frame from the rules. */
function antlerMeshes(material) {
  const board = new THREE.Mesh(tinted(new THREE.BoxGeometry(16, .5, 9).translate(0, -.25, 0), 'board'), material);
  const body = new THREE.Mesh(tinted(new THREE.BoxGeometry(14, 6.4, 7).translate(0, -3.7, 0), 'body'), material);
  const head = new THREE.Mesh(tinted(new THREE.BoxGeometry(4, 3, 2.6), 'body'), material);
  const tips = [0, 1].map(() => new THREE.Mesh(tinted(new THREE.ConeGeometry(.5, 8, 6), 'antler'), material));
  const torches = TORCHES.map(() => new THREE.Mesh(tinted(new THREE.CylinderGeometry(.35, .45, 1.9, 8).translate(0, -.95, 0), 'torch'), material));
  const flames = TORCHES.map(() => new THREE.Mesh(new THREE.SphereGeometry(.4, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc45a })));
  const roots = ROOTS.map(() => new THREE.Mesh(tinted(new THREE.ConeGeometry(.7, 2.6, 7).translate(0, 1.3, 0), 'root'), material));
  const all = [board, body, head, ...tips, ...torches, ...flames, ...roots];
  for (const m of all) { m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = true; }
  return { board, body, head, tips, torches, flames, roots, all };
}

export const forestView = {
  name: 'forest',
  build({ tinted: tint }) {
    const group = new THREE.Group();
    const material = tint('forest-plain', {});
    const land = new THREE.Mesh(staticGeometry(), material);
    land.castShadow = land.receiveShadow = true;
    land.name = 'forest-blocks';
    group.add(land);
    const a = antlerMeshes(material);
    group.add(...a.all);
    return {
      group,
      update(run) {
        const s = run.parts?.forest && (run.part === 'forest' ? run.story : run.parts.forest.story);
        if (!s?.board) return;
        const p = s.board.pose, st = s.antler;
        a.board.position.set(p.x, p.y, p.z);
        a.board.rotation.set(0, 0, 0);
        a.board.rotateY(-p.yaw);
        a.board.rotateZ(p.pitch);
        a.board.rotateX(p.roll);
        a.body.position.copy(a.board.position);
        a.body.quaternion.copy(a.board.quaternion);
        const sm = sample(st.clip, Math.max(0, (run.tick - st.since) / 60)), pts = points(st, sm);
        const head = fromRoot(st.root, sm.head);
        a.head.position.set(head.x, head.y, head.z);
        a.head.rotation.set(0, st.root.yaw, 0);
        ['L', 'R'].forEach((k, i) => {
          const t = pts.tips[k];
          a.tips[i].position.set((t.x + head.x) / 2, (t.y + head.y) / 2, (t.z + head.z) / 2);
          a.tips[i].lookAt(t.x, t.y, t.z);
          a.tips[i].rotateX(Math.PI / 2);
          a.tips[i].scale.set(1, Math.hypot(t.x - head.x, t.y - head.y, t.z - head.z) / 8, 1);
        });
        TORCHES.forEach((k, i) => {
          const t = pts.torches[k];
          a.torches[i].position.set(t.x, t.y, t.z);
          a.flames[i].position.set(t.x, t.y + .3, t.z);
          a.flames[i].visible = !!s.torches[i];
        });
        ROOTS.forEach((k, i) => {
          const r = pts.roots[k];
          a.roots[i].position.set(r.x, r.y - 1.3, r.z);
          a.roots[i].visible = s.roots[k] < 3;
        });
      }
    };
  }
};
