// The cave's picture (isle-cave). For now its blocks: the land of rooms as one height field read from the rules, the
// lake's water, the Listener's ledge, and what the rules show that is a rule (plan §1): the beam's exact path, the seal
// and its charge, and a ring on the floor for every noise, as far as it is heard. The full picture (isle-wood's hands,
// step C) replaces the blocks; the rings, the beam and the seal stay.
import * as THREE from 'three';
import { BOUNDS, DEEP, HALL, LAKE, LEDGE, inMountain, land } from '../../../../levels/isle/cave/land.js';
import { BEAM } from '../../../../levels/isle/cave/toys.js';

/** The height field of the blocks: 1 m cells over what the cave owns of the drawing (the mountain, the trail). */
const FIELD = { x0: 72, x1: 222, z0: -334, z1: -194, step: 1 };
/** What the cave draws itself, not the Hearth's drawing of the isle's body (view/stages/isle/hearth/land.js). */
export function drawnByCave(x, z) {
  if (x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1) return false;
  if (inMountain(x, z)) return true;
  // The trail, cut into the hill: where the cave's land is not the body's.
  return x < 116 && z > -222 && z < -194;
}

const TINT = { floor: [.27, .27, .3], rock: [.24, .24, .27], ground: [.35, .34, .32], bed: [.18, .2, .23] };

function fieldGeometry() {
  const { x0, x1, z0, z1, step } = FIELD, nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step);
  const pos = [], tint = [], index = [], row = nx + 1;
  const heightOf = (x, z) => land(x, z) ?? (DEEP.x0 <= x && x <= DEEP.x1 && DEEP.z0 <= z && z <= DEEP.z1 ? LAKE.y - 6 : -7);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * step, z = z0 + j * step, y = heightOf(x, z);
    pos.push(x, y, z);
    const role = land(x, z) === null ? 'bed' : !inMountain(x, z) ? 'ground' : y > 26 ? 'rock' : 'floor';
    tint.push(...TINT[role]);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const cx = x0 + (i + .5) * step, cz = z0 + (j + .5) * step;
    if (!drawnByCave(cx, cz)) continue;
    const a = j * row + i;
    index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('_tint', new THREE.Float32BufferAttribute(tint, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

let field = null;
const fieldOnce = () => (field ??= fieldGeometry());

/** The noise rings: each grows to its reach in .5 s and fades; at most this many at once. */
const RINGS = 24, RING_TICKS = 30;
/** The cave's notes wherever the hero is (as its script keeps them; not imported, the script imports the rules). */
const notes = run => run.part === 'cave' ? run.story : run.parts?.cave?.story;

export const caveView = {
  name: 'cave',
  // The pillar of light of its fire, before the hall's bowl is lit: the fire's place over the vault.
  pillar: { x: HALL.x, y: HALL.y, z: HALL.z - 7 },
  fire: { x: HALL.x, y: HALL.y + 3, z: HALL.z - 7, reach: 170, box: { x0: BOUNDS.x0, z0: BOUNDS.z0, x1: BOUNDS.x1, z1: -158 } },
  // The most that stand at once (one group awake at a time); the soldier is the crowd's (horde.js: the husk's file).
  foes: { ringer: 5, digger: 2, soldier: 1 }, files: ['husk', 'ringer', 'digger'],
  shapes: () => [
    { geometry: fieldOnce() },
    // The lake's water, its surface where the rules put it.
    { role: 'pool', x0: DEEP.x0, x1: DEEP.x1, y0: LAKE.water - .3, y1: LAKE.water - .05, z0: DEEP.z0, z1: DEEP.z1 },
    { role: 'deck', x0: LEDGE.x0, x1: LEDGE.x1, y0: LEDGE.low, y1: LEDGE.top, z0: LEDGE.z0, z1: LEDGE.z1 }
  ],
  build({ toon }) {
    const group = new THREE.Group();
    // The beam: one thin box a leg, laid along the rules' own path every frame.
    const beamMat = toon({ key: 'cave-beam', ash: false, albedo: 'diffuseColor.rgb = vec3(.9, .92, 1.); glow = vec3(1.4, 1.35, 1.2);' });
    const legs = Array.from({ length: 4 }, () => new THREE.Mesh(new THREE.BoxGeometry(.12, .12, 1), beamMat));
    legs.forEach(m => { m.visible = false; group.add(m); });
    // The seal: a disc of crystal in the door, its charge filling it from below; open, it is gone.
    const sealMat = toon({ key: 'cave-seal', ash: false, albedo: 'diffuseColor.rgb = vec3(.7, .6, .95); glow = vec3(.5, .4, 1.1);' });
    const seal = new THREE.Mesh(new THREE.BoxGeometry(8, 4, .4), sealMat);
    seal.position.set(BEAM.seal.x, LAKE.y + 2, BEAM.seal.z);
    const charge = new THREE.Mesh(new THREE.BoxGeometry(8.1, 1, .45), beamMat);
    charge.position.set(BEAM.seal.x, LAKE.y, BEAM.seal.z);
    group.add(seal, charge);
    // The rings of noise: flat rings on the floor, one draw for all.
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xc8b8ff, transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide });
    const rings = new THREE.InstancedMesh(new THREE.RingGeometry(.94, 1, 48).rotateX(-Math.PI / 2), ringMat, RINGS);
    rings.count = 0;
    rings.frustumCulled = false;
    group.add(rings);
    const live = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    return {
      group,
      event(e, run) {
        if (e.type !== 'heard') return;
        live.push({ x: e.x, z: e.z, y: e.y, r: e.r, tick: run.tick });
        if (live.length > RINGS) live.shift();
      },
      reset() { live.length = 0; },
      update(run) {
        const s = notes(run);
        const beam = s?.beam;
        legs.forEach((leg, i) => {
          const a = beam?.path?.[i], b = beam?.path?.[i + 1];
          leg.visible = Boolean(a && b && run.part === 'cave');
          if (!leg.visible) return;
          const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
          leg.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
          leg.scale.set(1, 1, len);
          leg.lookAt(b.x, b.y, b.z);
        });
        const open = !!s?.seal?.open;
        seal.visible = !open;
        charge.visible = !open && (s?.seal?.charge ?? 0) > 0;
        if (charge.visible) {
          const k = s.seal.charge / 60;
          charge.scale.y = Math.max(.05, k * 4);
          charge.position.y = LAKE.y + k * 2;
        }
        let n = 0;
        for (const ring of live) {
          const age = run.tick - ring.tick;
          if (age < 0 || age > RING_TICKS * 2) continue;
          const k = Math.min(1, age / RING_TICKS), r = Math.max(.2, ring.r * k);
          rings.setMatrixAt(n++, m.compose(v.set(ring.x, ring.y + .06, ring.z), q, sc.set(r, 1, r)));
        }
        rings.count = n;
        rings.instanceMatrix.needsUpdate = true;
      }
    };
  }
};
