// The cave's picture (isle-cave). Its blocks, with their light: the land of rooms as one height field read from the
// rules, a ceiling over every room, the lake's water, the Listener's ledge; inside, the hour bent to ink blue with no day
// in it, the lantern's warm pool, the crystals' own colours on the ground when they ring. And what the rules show that
// is a rule (plan §1): the beam's exact path, the seal and its charge, a ring on the floor for every noise as far as it
// is heard, dust from the ceiling over it. The full picture (isle-wood's hands, step C) replaces the blocks; the light,
// the rings, the beam and the seal stay.
import * as THREE from 'three';
import { vaultPicture } from './vault.js';
import { listenerTells } from './tells.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ANTE, BOUNDS, BOWL, CEILINGS, CRATER, DORN, LISTENER_AT, NIB, SUN, inRoom, rock, DEEP, FORD_1, FORD_2, HALL, HAMMER, LAKE, LEDGE, ceilingAt, inMountain, land, roomAt } from '../../../../levels/isle/cave/land.js';
import { BODY_GRID } from '../../../../levels/isle/body.js';
import { BEAM, BELLS, THINGS } from '../../../../levels/isle/cave/toys.js';
import { LISTENER } from '../../../../levels/isle/cave/listener.js';
import { HOURS } from '../mood.js';
import { body } from '../meadow/full/folk.js';

/** The height field of the blocks: 1 m cells over what the cave owns of the drawing (the mountain, the trail). */
const FIELD = { x0: 72, x1: 222, z0: -334, z1: -194, step: 1 };
const EYE_RADIUS = HALL.r + 5;
// At the east jamb the grid folds back towards the antechamber. Unlike the
// rest of the hall rim, these faces look at the eye as it backs out of the hall.
// Include half a cell around the sloping faces, as for the land's usual margin.
const jamb = HALL.x + Math.sqrt(HALL.r ** 2 - (ANTE.z0 - HALL.z) ** 2);
const atJamb = (x, z) => x > jamb + .5 * FIELD.step && x < ANTE.x1 + .5 * FIELD.step &&
  z > ANTE.z0 - 1.5 * FIELD.step && z < ANTE.z0 + .5 * FIELD.step;
/** The camera can stand inside the mountain here. A foothill boulder's edge must stay outside. */
export const reachesHall = (x, z, radius) => Math.hypot(x - HALL.x, z - HALL.z) < EYE_RADIUS + radius;
/** What the cave draws itself, not the Hearth's drawing of the isle's body (view/stages/isle/hearth/land.js). */
export function drawnByCave(x, z) {
  if (x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1) return false;
  if (inMountain(x, z)) return true;
  // The trail, cut into the hill: where the cave's land is not the body's.
  // Up to the bore's first metres, which the mountain's oval does not reach.
  return x < 120 && z > -222 && z < -194;
}

const TINT = { floor: [.27, .27, .3], rock: [.24, .24, .27], ground: [.35, .34, .32], bed: [.18, .2, .23], ceiling: [.16, .16, .2] };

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
  // Each cell: 0 not the cave's, 1 drawn here, 2 the crater's own (craterGeometry).
  const cell = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const cx = x0 + (i + .5) * step, cz = z0 + (j + .5) * step;
    // The Hearth leaves out its 4 m cells whose middle is the cave's: the cave draws those too, else a seam of quarter
    // cells is drawn by neither.
    const G = BODY_GRID, hx = G.x0 + (Math.floor((cx - G.x0) / G.step) + .5) * G.step, hz = G.z0 + (Math.floor((cz - G.z0) / G.step) + .5) * G.step;
    if (!drawnByCave(cx, cz) && !drawnByCave(hx, hz)) continue;
    // The crater's terraces are drawn as they are (craterGeometry): a grid over steps of half a metre would lean them.
    // Not where something stands over a terrace (the stair up to the shelf): the grid draws that.
    const cr = Math.hypot(cx - CRATER.x, cz - CRATER.z), terrace = cr <= CRATER.flat ? CRATER.floor : Math.min(CRATER.rim, CRATER.floor + .5 * Math.ceil((cr - CRATER.flat) / .5));
    if (cr < CRATER.r - .75 && Math.abs((land(cx, cz) ?? terrace) - terrace) < .01) { cell[j * nx + i] = 2; continue; }
    cell[j * nx + i] = 1;
    const a = j * row + i;
    index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
  }
  drawn = { nx, nz, row, cell, height: Float32Array.from({ length: row * (nz + 1) }, (_, i) => pos[i * 3 + 1]) };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('_tint', new THREE.Float32BufferAttribute(tint, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return mergeGeometries([g.toNonIndexed(), skirtGeometry(pos, cell, nx, nz, row)]);
}

/**
 * Seen from outside, a place is closed (the driver's rule after the shore's blind player saw the hall's columns through
 * the mountain's cut south flank): where a drawn cell of the field meets one that is not the cave's, a wall of rock
 * hangs from its edge down to the sea's floor, both ways round. Where the Hearth's land lies against it, the wall stands
 * under that land and is not seen.
 */
function skirtGeometry(pos, cell, nx, nz, row) {
  const out = [], tint = [], at = v => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], low = -7;
  const quad = (a, b) => {
    const [ax, ay, az] = at(a), [bx, by, bz] = at(b);
    if (Math.max(ay, by) <= low + .01) return;
    // Both windings: the wall is seen from outside, and from a room's side it stands inside the rock.
    out.push(ax, ay, az, bx, by, bz, bx, low, bz, ax, ay, az, bx, low, bz, ax, low, az,
      ax, ay, az, bx, low, bz, bx, by, bz, ax, ay, az, ax, low, az, bx, low, bz);
    for (let k = 0; k < 12; k++) tint.push(...TINT.rock);
  };
  const drawn = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && cell[j * nx + i] !== 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (cell[j * nx + i] !== 1) continue;
    const a = j * row + i;
    if (!drawn(i, j - 1)) quad(a, a + 1);
    if (!drawn(i, j + 1)) quad(a + row, a + row + 1);
    if (!drawn(i - 1, j)) quad(a, a + row);
    if (!drawn(i + 1, j)) quad(a + 1, a + row + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.setAttribute('_tint', new THREE.Float32BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
}

/** The ceilings: a slab of rock over each room, a metre thick, its underside at the room's ceiling. */
function ceilingGeometry() {
  const parts = [];
  const tinted = g => {
    const n = g.attributes.position.count, t = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) t.set(TINT.ceiling, i * 3);
    g.setAttribute('_tint', new THREE.BufferAttribute(t, 3));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', '_tint'].includes(name)) g.deleteAttribute(name);
    return g.index ? g.toNonIndexed() : g;
  };
  for (const c of CEILINGS) {
    if (c.rect) parts.push(tinted(new THREE.BoxGeometry(c.rect.x1 - c.rect.x0 + 2, 1, c.rect.z1 - c.rect.z0 + 2).translate((c.rect.x0 + c.rect.x1) / 2, c.y + .5, (c.rect.z0 + c.rect.z1) / 2)));
    else if (c.disc === HALL) {
      // The roof keeps the same aperture as the four fixed supports. Its plug falls in the finale.
      const rim = new THREE.Shape();
      rim.absarc(0, 0, HALL.r + 1, 0, 2 * Math.PI, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, HALL.hole, 0, 2 * Math.PI, true);
      rim.holes.push(hole);
      parts.push(tinted(new THREE.ExtrudeGeometry(rim, { depth: HALL.roof - c.y, bevelEnabled: false, curveSegments: 20 })
        .rotateX(-Math.PI / 2).translate(HALL.x, c.y, HALL.z)));
    } else if (c.disc) parts.push(tinted(new THREE.CylinderGeometry(c.disc.r + 1, c.disc.r + 1, 1, 40).translate(c.disc.x, c.y + .5, c.disc.z)));
    else for (let i = 0; i + 1 < c.path.length; i++) {
      const [ax, az, , ah] = c.path[i], [bx, bz, , bh] = c.path[i + 1], len = Math.hypot(bx - ax, bz - az);
      parts.push(tinted(new THREE.BoxGeometry(Math.max(ah, bh) * 2 + 2, 1, len + 2).rotateY(Math.atan2(bx - ax, bz - az)).translate((ax + bx) / 2, c.y + .5, (az + bz) / 2)));
    }
  }
  return mergeGeometries(parts);
}

/** The crater as the rules have it: a flat floor, terraces of half a metre up to the rim, the rock wall round them. */
function craterGeometry() {
  const { x, z, r, flat, floor } = CRATER, parts = [];
  const tint = (g, colour) => {
    g = g.index ? g.toNonIndexed() : g;
    const n = g.attributes.position.count, t = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) t.set(colour, i * 3);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal'].includes(name)) g.deleteAttribute(name);
    g.setAttribute('_tint', new THREE.BufferAttribute(t, 3));
    return g;
  };
  parts.push(tint(new THREE.CircleGeometry(flat, 48).rotateX(-Math.PI / 2).translate(x, floor, z), TINT.floor));
  for (let k = 0; flat + .5 * k < r; k++) {
    const r0 = flat + .5 * k, r1 = r0 + .5, y = floor + .5 * (k + 1);
    parts.push(tint(new THREE.RingGeometry(r0, r1, 64).rotateX(-Math.PI / 2).translate(x, y, z), TINT.floor));
    // The step's face, looking in toward the middle.
    parts.push(tint(new THREE.CylinderGeometry(r0, r0, .5, 64, 1, true).scale(-1, 1, 1).translate(x, y - .25, z), TINT.rock));
  }
  // The rock round the rim, up to the ceiling, its face inward.
  parts.push(tint(new THREE.CylinderGeometry(r + .1, r + .1, 13, 64, 1, true).scale(-1, 1, 1).translate(x, floor + 4 + 6.5, z), TINT.rock));
  return mergeGeometries(parts);
}

let field = null, ceilings = null, crater = null, drawn = null;
/**
 * Whether (x, y, z) is under the rock as the field draws it. Its walls lean over one cell of the grid, up to a metre
 * into the rooms the rules have: an eye kept only out of the rules' rock stood behind a drawn corner (by the beam's first
 * prism the whole picture was wall). Not round the Listener's hall, whose rim is taken out of the eye's way (`soft`).
 */
export function underDrawn(x, y, z) {
  if (Math.hypot(x - HALL.x, z - HALL.z) < HALL.r + 2) return false;
  fieldOnce();
  const u = (x - FIELD.x0) / FIELD.step, v = (z - FIELD.z0) / FIELD.step, i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= drawn.nx || j >= drawn.nz || drawn.cell[j * drawn.nx + i] !== 1) return false;
  // The cell's two triangles, as fieldGeometry lays them.
  const a = j * drawn.row + i, fu = u - i, fv = v - j, h = drawn.height, b = h[a + 1], c = h[a + drawn.row];
  return y < (fu + fv < 1 ? h[a] + fu * (b - h[a]) + fv * (c - h[a]) : h[a + drawn.row + 1] + (1 - fu) * (c - h[a + drawn.row + 1]) + (1 - fv) * (b - h[a + drawn.row + 1]));
}
const craterOnce = () => (crater ??= craterGeometry());
const fieldOnce = () => (field ??= fieldGeometry());
const ceilingsOnce = () => (ceilings ??= ceilingGeometry());

/** The noise rings: each grows to its reach in .5 s and fades in 1 s; at most this many at once. */
const RINGS = 24, RING_TICKS = 30;
/** The cave's notes wherever the hero is (as its script keeps them; not imported, the script imports the rules). */
const inRoomOrRim = (x, z) => inRoom(x, z) || land(x, z) !== null && land(x, z) < rock(x, z) - .5;
const notes = run => run.part === 'cave' ? run.story : run.parts?.cave?.story;
/** Inside: in one of the cave's rooms (the trail and the mountain's outside are the isle's day). */
const inside = run => run.part === 'cave' && roomAt(run.hero.x, run.hero.z, run.hero.y + .2) !== null;

/** The crystals' own light: rose on the road, blue aside (radiance, as the warm lights take it). */
const GLOW = { rose: [1.5, .55, 1.25], blue: [.45, .85, 1.7] };
const LANTERN = [1, .62, .3];
const CRYSTALS = THINGS.filter(t => t.kind === 'cluster' || t.kind === 'prism');
/** The vault fallen (the end of her fight): the light of the isle's hour falls in, sun, long sunset, or the moon. */
const vaultDown = run => !!notes(run)?.vault?.down;
/** The colour of the hour in the hall's shaft: the hour of the fires lit (morning, noon, sunset; the moon at night). */
const shaftColour = run => {
  const hour = HOURS[Math.min(HOURS.length - 1, run.lit?.length ?? 0)], night = hour.sun?.[1] < .3 && (run.lit?.length ?? 0) >= 4;
  return night ? [.55, .7, 1.1] : hour.sunlight.map(v => v / Math.max(...hour.sunlight) * 1.6);
};

// On giving up a repeated lure halfway she listens without a target, yet
// the noise she heard is newer than her last attack. Fan the ears back,
// one following the other, then let the ordinary Listen clip take over.
function searchEars({ group, update }) {
  const ears = ['EarL1', 'EarR1'].map(name => group.getObjectByName(name));
  const base = ears.map(ear => ear?.quaternion.clone());
  const weight = [0, 0];
  return (e, tick, dt) => {
    // The mixer may skip writing an unchanged track. Never feed our offset back into it.
    for (let i = 0; i < ears.length; i++) if (weight[i]) ears[i].quaternion.copy(base[i]);
    update(dt);
    const searching = e?.state === 'move' && !e.goal && e.listenUntil > tick && e.ears?.heardTick > e.moveTick;
    ears.forEach((ear, i) => {
      if (!ear) return;
      const t = searching ? (tick - e.listenUntil + LISTENER.listen - i * 12) / 48 : 0;
      const sweep = t > 0 && t < 1 ? Math.sin(Math.PI * t) : 0;
      weight[i] += (sweep - weight[i]) * Math.min(1, dt * 22);
      if (weight[i] < .001 || !e) { weight[i] = 0; return; }
      base[i].copy(ear.quaternion);
      // The two root bones have different local axes. Fold out as well as
      // back so neither blade crosses the crystals along her spine.
      ear.rotateZ((i ? .64 : .4) * weight[i]);
      ear.rotateX((i ? .27 : -.56) * weight[i]);
    });
  };
}

/** The clip of the Listener's state, and the rate that lands a blow's frame on the rules' hit (`blows` of her file). */
const LISTENER_CLIP = { snap: 'Snap', sweep: 'Sweep', charge: 'Charge', beam: 'Beam', shards: 'Shake' };
function poseListener(run, s, L, dt, tells) {
  const e = run.part === 'cave' ? run.enemies.find(f => f.guard === 'listener') : null, st = s?.listener;
  L.group.visible = run.part === 'cave';
  const mark = e?.state === 'tell' ? run.marks.find(m => m.enemyId === e.id && m.cast === e.cast) : null;
  tells.update(e, mark, run.marks);
  if (!L.group.visible) return;
  let clip = 'Sleep', rate = 1, once = false, ears = .25;
  if (e) {
    L.group.position.set(e.x, e.y ?? HALL.y, e.z);
    L.group.rotation.y = Math.atan2(e.fx, e.fz);
    if (e.state === 'finale') {
      const t = e.stateTick - (s.vault.end?.start ?? (s.vault.down ? 0 : 80));
      clip = t <= 0 ? 'Charge' : t < 100 ? 'WalkSoft' : t < 170 ? 'Face' : 'Healed';
      once = clip === 'Healed';
      ears = t < 100 ? .6 : .24;
    } else if (e.state === 'tell') {
      clip = LISTENER_CLIP[e.move] ?? 'Snap';
      const blow = L.blows?.[clip], c = L.clips[clip], hit = clip === 'Beam' ? 44 : mark?.total;
      if (blow && c && hit) rate = c.duration * blow.hit / (hit / 60);
      once = clip !== 'Charge';
      ears = 1.2;
    } else if (e.state === 'open' || e.state === 'stun') {
      const facingSun = s.vault?.face === run.tick - e.stateTick;
      clip = facingSun ? 'Face' : 'Knee'; once = !facingSun; ears = .1;
      rate = (L.clips[clip]?.duration ?? 2) * 60 / e.stateTicks;
    } else if (e.state === 'shift') { clip = !e.part ? 'Wake' : e.stateTick < 68 ? 'Charge' : 'Hurt'; once = clip !== 'Charge'; ears = 1.4; }
    else if (e.state === 'awake') { clip = 'Rest'; ears = .3; }
    else if (e.calm > run.tick) { clip = 'Wake'; once = true; ears = .9; }
    else if (e.listenUntil > run.tick || e.state === 'recover') { clip = 'Listen'; ears = 1; }
    else { clip = 'WalkSoft'; rate = .9; ears = .5; }
  } else {
    const at = st?.won ? SUN : LISTENER_AT;
    L.group.position.set(at.x, HALL.y, at.z);
    if (st?.won) { clip = 'Rest'; L.group.rotation.y = 0; }
  }
  // The seams in her armour open at sword height. The light goes out with the opening.
  const open = e && (e.state === 'open' || e.state === 'stun');
  const light = open ? Math.min(1, (e.stateTick + 1) / 5, (e.stateTicks - e.stateTick) / 12) : 0;
  L.uniforms.uOpening.value.set(L.group.position.x, L.group.position.y + 1.45, L.group.position.z, light);
  L.uniforms.uCracked.value = s?.vault?.cracked && !st?.won ? 1 : 0;
  L.uniforms.uEars.value += (ears - L.uniforms.uEars.value) * Math.min(1, dt * 6);
  L.play(clip, rate, once);
  L.searchEars(e, run.tick, dt);
}

// After lighting the bowl the eye can look through her back. Use the closest
// point of the whole sightline (including his chest, under her overhang) in
// the resting body's local ellipsoid. All shells, ears and feet fade together.
export function restingFade(run, eye) {
  if (!eye || run.part !== 'cave' || run.story.listener?.mode !== 'healed' || !run.lit.includes('cave')) return 0;
  const h = run.hero;
  const x = (h.x - SUN.x) / 2.45, z = (h.z - SUN.z) / 4.25, y = (h.y + .9 - HALL.y - 1.5) / 2.25;
  const dx = (eye.x - h.x) / 2.45, dz = (eye.z - h.z) / 4.25, dy = (eye.y - h.y - .9) / 2.25;
  const t = THREE.MathUtils.clamp(-(x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz || 1), 0, 1);
  const gap = Math.hypot(x + t * dx, y + t * dy, z + t * dz);
  // At contact leave a trace of the solid in front of him, even under the shell.
  const near = 1 - THREE.MathUtils.smoothstep(Math.hypot(x, y, z), .65, 1.12);
  return (1 - THREE.MathUtils.smoothstep(gap, .89, 1.23)) * (1 - near * .2);
}

// Clearance to the Listener's long body in the camera's view, before the minimum for the low angle.
function flankGap(h, e) {
  const u = Math.max(-3.5, Math.min(3.5, (h.x - e.x) * e.fx + (h.z - e.z) * e.fz));
  return Math.hypot(h.x - (e.x + e.fx * u), h.z - (e.z + e.fz * u)) - e.radius;
}

export const caveView = {
  name: 'cave',
  // The pillar of light of its fire, before the hall's bowl is lit: the fire's place over the vault.
  pillar: { x: HALL.x, y: HALL.y, z: HALL.z - 7 },
  fire: { x: HALL.x, y: HALL.y + 3, z: HALL.z - 7, reach: 170, box: { x0: BOUNDS.x0, z0: BOUNDS.z0, x1: BOUNDS.x1, z1: -158 } },
  // The most that stand at once (one group awake at a time); the soldier is the crowd's (horde.js: the husk's file).
  foes: { ringer: 5, digger: 2, soldier: 1 }, files: ['husk', 'ringer', 'digger', 'nib', 'dorn', 'listener'],
  shapes: () => [
    { geometry: fieldOnce() },
    { geometry: ceilingsOnce() },
    { geometry: craterOnce() },
    // The lake's water, its surface where the rules put it.
    { role: 'pool', x0: DEEP.x0, x1: DEEP.x1, y0: LAKE.water - .3, y1: LAKE.water - .05, z0: DEEP.z0, z1: DEEP.z1 },
    { role: 'deck', x0: LEDGE.x0, x1: LEDGE.x1, y0: LEDGE.low, y1: LEDGE.top, z0: LEDGE.z0, z1: LEDGE.z1 },
    // The fords stand out of the dark water, pale like the shore: where one walks is seen (hands-1: four falls).
    ...[FORD_1, FORD_2].map(f => ({ role: 'stair', x0: f.x0, x1: f.x1, y0: f.y - .4, y1: f.y + .03, z0: f.z0, z1: f.z1 }))
  ],
  /**
   * The Listener's hall has no fourth wall: while the hero is in it, the eye may stand in the rock round it (5 m deep,
   * up to under its vault) and look in. Its rock is drawn from the inside only (the field's faces look up and in, the
   * ceilings' slabs out), so from there the hall is seen whole; a column on the line is cut out (cave-column).
   */
  /** The Listener for the eye: the middle of her body and the hero's gap to it, measured to the line along her length
   *  (a capsule 7 m long, as wide as her), as Old Antler's (src/camera.js keeps a duel's distance by it). */
  foeBody(run, e) {
    if (e.guard !== 'listener') return null;
    // She has no belly to stand under (it hangs low): the eye never goes in under her (camera.js UNDER, 2 m).
    return { x: e.x, z: e.z, gap: Math.max(2.2, flankGap(run.hero, e)) };
  },
  /** In her hall the eye stands farther back and higher in her duel (its rock round it is soft, `soft`), and goes round
   *  faster. */
  duelShell(run, portrait) {
    const h = run.hero;
    if (run.part !== 'cave' || Math.hypot(h.x - HALL.x, h.z - HALL.z) > HALL.r || Math.abs(h.y - HALL.y) > 3) return null;
    // He can press into her flank while sliding along it. Leading by his full velocity then puts the eye
    // on the wrong side of her. Look up to .8 s ahead, but only as far as the space he has left.
    const e = run.enemies.find(f => f.guard === 'listener');
    const speed = Math.hypot(h.vx, h.vz);
    const room = e ? Math.max(0, flankGap(h, e) - run.tuning.hero.radius) : 0;
    const round = { drift: 2.4, cap: 80, lead: speed > 0 ? Math.min(.8, room / speed) : 0 };
    return portrait ? { back: 4, up: 4, ...round } : { back: 3.5, up: 5, ...round };
  },
  soft(x, y, z, run) {
    const h = run?.hero;
    if (!h || run.part !== 'cave' || Math.hypot(h.x - HALL.x, h.z - HALL.z) > HALL.r || Math.abs(h.y - HALL.y) > 3) return false;
    const d = Math.hypot(x - HALL.x, z - HALL.z);
    // The mountain extends 7 m beyond the hall. Stay inside its outer face, including the grid rim.
    return d > HALL.r - 1 && d < EYE_RADIUS && y > HALL.y + .5 && y < HALL.vault - 4 && !atJamb(x, z);
  },
  /** The eye keeps under the rooms' ceilings and out of their rock. */
  eyeBlock(x, y, z, run) {
    if (atJamb(x, z) && y > HALL.y && y < HALL.vault) return true;
    if (run && vaultDown(run) && Math.hypot(x - SUN.x, z - SUN.z) < HALL.hole - .6) return false;
    if (x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1 || !inMountain(x, z)) return false;
    const top = ceilingAt(x, z);
    if (top !== null) return y > top - .6 || underDrawn(x, y, z);
    // Out of the rooms (their rim too) the rock stands as high as the mountain: the eye stays out of it.
    return !inRoomOrRim(x, z) && y < rock(x, z);
  },
  /** Inside the mountain the hour is bent: no sun and no day's fog, ink blue, the warm lights at their night strength. */
  bend(run, hour) {
    if (!hour || !inside(run)) return null;
    // The far dark is a teal-blue haze with depth, not flat navy: large rooms feel large.
    const ink = [.035, .075, .11];
    return {
      sunlight: [.03, .03, .05], skylight: [.11, .13, .26], bounce: [.05, .055, .11], side: [.2, .2, .4],
      horizonAway: ink, horizonSun: ink, middleAway: [.025, .05, .08], middleSun: [.025, .05, .08], skyTop: [.01, .02, .035],
      airDensity: [.009, 1.6, .55, 1], airHeight: [.6, 0, 70, 0], night: [0, 0, 1, 0]
    };
  },
  /** The lantern's warm pool round the hero, and the crystals that ring: the nearest of them throw their colour. */
  lights(run) {
    const out = [];
    if (run.part !== 'cave') return out;
    const { hero } = run, quiet = run.tale?.quietUntil != null && !run.tale?.mended;
    // A bell listening at his face: the lantern holds its breath too.
    const held = run.enemies.some(e => e.listening > 0 && Math.hypot(e.x - hero.x, e.z - hero.z) < 1.9) ? .55 : 1;
    if (inside(run)) out.push({ x: hero.x, y: hero.y + 1.3, z: hero.z, r: quiet ? 5 : 7, strength: (quiet ? .7 : 1.05) * held, color: LANTERN });
    const toys = run.world?.toys ?? {};
    const lit = CRYSTALS.map(t => ({ t, k: Math.max(0, ((toys[t.id]?.chime ?? 0) - run.tick) / 240) })).filter(c => c.k > 0)
      .sort((a, b) => Math.hypot(a.t.x - hero.x, a.t.z - hero.z) - Math.hypot(b.t.x - hero.x, b.t.z - hero.z)).slice(0, 3);
    for (const { t, k } of lit) out.push({ x: t.x, y: t.y + (t.size ?? 1.6) * .6, z: t.z, r: 4 + (t.size ?? 2) * 1.6, strength: 1.6 * Math.min(1, k * 1.6), color: GLOW[t.family ?? 'rose'], steady: true });
    if (vaultDown(run)) out.push({ x: SUN.x, y: HALL.y + 4, z: SUN.z, r: SUN.r + 6, strength: 2.2, color: shaftColour(run), steady: true });
    if (run.lit?.includes('cave')) out.push({ x: caveView.fire.x, y: caveView.fire.y, z: caveView.fire.z, r: 18, strength: 2.6 });
    return out;
  },
  build({ toon, effects }, files = {}) {
    const group = new THREE.Group();
    // The beam: a thin line of dust in light, and a soft halo round it; one leg a pair, laid along the rules' path.
    const core = new THREE.MeshBasicMaterial({ color: 0xfff6e8, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false });
    const halo = new THREE.MeshBasicMaterial({ color: 0xd8c8ff, transparent: true, opacity: .09, blending: THREE.AdditiveBlending, depthWrite: false });
    const legs = Array.from({ length: 4 }, () => {
      const leg = new THREE.Group();
      leg.add(new THREE.Mesh(new THREE.BoxGeometry(.035, .035, 1), core), new THREE.Mesh(new THREE.BoxGeometry(.28, .28, 1), halo));
      leg.visible = false;
      group.add(leg);
      return leg;
    });
    // The hammer where it lies in the crater, its head in gold cracks (until it is taken; the hero wears it then).
    const steel = toon({ key: 'cave-hammer', ash: false, albedo: 'diffuseColor.rgb = vec3(.42, .42, .46); glow = vec3(1.6, 1.05, .3) * (.35 + .25 * sin(uTime * 1.7)) * step(.5, fract(vAt.y * 3. + vAt.x * 2.));' });
    const wood = toon({ key: 'cave-hammer-haft', ash: false, albedo: 'diffuseColor.rgb = vec3(.32, .22, .14);' });
    const hammer = new THREE.Group();
    hammer.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, .62, .62), steel), new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, 1.6, 8).rotateZ(Math.PI / 2).translate(1.2, 0, 0), wood));
    // Lying on its side, lower than a step: no stone at body height over the floor (check.py ground).
    hammer.position.set(HAMMER.x, CRATER.floor + .22, HAMMER.z);
    hammer.scale.set(1, .7, 1);
    hammer.rotation.set(0, .6, .1);
    group.add(hammer);
    // A digger's heap of earth where it runs under the floor (its body is under the ground then): two at most.
    const earth = toon({ key: 'cave-heap', ash: false, albedo: 'diffuseColor.rgb = vec3(.3, .25, .27) * (.8 + .4 * vnoise(vAt.xz * 4.));' });
    const heaps = [0, 1].map(() => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(.9, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .45, 1), earth);
      m.visible = false;
      group.add(m);
      return m;
    });
    // The shaft of the hour through the fallen vault: a soft cone of light from the hole to the circle on the floor.
    const shaftMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: .05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(HALL.hole, SUN.r, HALL.roof - HALL.y, 40, 1, true).translate(SUN.x, (HALL.roof + HALL.y) / 2, SUN.z), shaftMat);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(SUN.r, 48).rotateX(-Math.PI / 2).translate(SUN.x, HALL.y + .05, SUN.z), shaftMat.clone());
    pool.material.opacity = .14;
    shaft.visible = pool.visible = false;
    const plug = new THREE.Mesh(new THREE.CylinderGeometry(HALL.hole, HALL.hole, HALL.roof - HALL.vault, 40)
      .translate(HALL.x, (HALL.roof + HALL.vault) / 2, HALL.z), toon({ key: 'vault-plug', ash: false, albedo: 'diffuseColor.rgb = vec3(.16, .16, .2);' }));
    plug.castShadow = true;
    group.add(shaft, pool, plug);
    // The last fire. A low rim catches the light, then the flame rises out of it.
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.15, .45, .85, 12).translate(BOWL.x, HALL.y + .425, BOWL.z),
      toon({ key: 'listener-bowl', ash: false, albedo: 'diffuseColor.rgb = vec3(.28, .22, .25); glow += vec3(1., .65, .14) * smoothstep(.72, .79, vAt.y - 12.);' }));
    // When looking back through the flame, leave its bright edge around him.
    // Project into the plane of his chest so the opening follows his size in both formats.
    const chest = new THREE.Vector3();
    const fire = new THREE.Mesh(new THREE.OctahedronGeometry(.68), new THREE.ShaderMaterial({
      transparent: true, uniforms: { uChest: { value: chest } },
      vertexShader: `varying vec3 vEye;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.);
  vEye = p.xyz;
  gl_Position = projectionMatrix * p;
}`,
      fragmentShader: `uniform vec3 uChest;
varying vec3 vEye;
void main() {
  vec3 hero = (viewMatrix * vec4(uChest, 1.)).xyz;
  vec2 off = vEye.xy * (hero.z / vEye.z) - hero.xy;
  float rim = smoothstep(.91, 1.22, length(off / vec2(.53, 1.04)));
  float alpha = mix(1., rim, smoothstep(-.1, .25, vEye.z - hero.z));
  if (alpha < .01) discard;
  gl_FragColor = vec4(3., 1.8, .46, alpha);
}`
    }));
    fire.material.userData.sightCut = true;
    group.add(bowl, fire);
    // The lake's water: dark teal with a slow shimmer and a pale line where it meets the shore and the fords.
    const water = new THREE.Mesh(new THREE.PlaneGeometry(DEEP.x1 - DEEP.x0, DEEP.z1 - DEEP.z0, 1, 1).rotateX(-Math.PI / 2)
      .translate((DEEP.x0 + DEEP.x1) / 2, LAKE.water - .02, (DEEP.z0 + DEEP.z1) / 2), toon({ key: 'cave-water', ash: false,
      albedo: 'diffuseColor.rgb = vec3(.03, .09, .12); glow = vec3(.05, .18, .22) * (.55 + .45 * vnoise(vAt.xz * .6 + uTime * .15)) + vec3(.4, .7, .8) * pow(vnoise(vAt.xz * 3.1 - uTime * .4), 6.) * .6;' }));
    group.add(water);
    // Nib in the gallery's niche, Dorn by his shaft (isle-cast's models), grey stone until the cave's fire wakes him.
    const nib = files.nib && body(toon, files.nib, 'nib', {
      head: 'varying float vEyes;\n', vertexHead: 'attribute float _eyes;\n', vertex: 'vEyes = _eyes;\n',
      albedo: 'glow += vEyes * smoothstep(.04, .14, diffuseColor.b - diffuseColor.g) * vec3(.9, .5, 1.6) * 1.4;'
    });
    const dorn = files.dorn && body(toon, files.dorn, 'dorn');
    if (nib) { nib.group.position.set(NIB.x, land(NIB.x, NIB.z) ?? 12, NIB.z); nib.group.rotation.y = 0; group.add(nib.group); }
    if (dorn) { dorn.group.position.set(DORN.x, land(DORN.x, DORN.z) ?? LAKE.y, DORN.z); dorn.group.rotation.y = Math.PI / 2; group.add(dorn.group); }
    let nibWave = -1, dornLaugh = -1;
    // The Listener (isle-cast-2's model): slate and moss, her glass ears lit pale blue while she listens, violet veins
    // of the sickness pulsing in her cracks. Asleep on her far ring until the hero comes in.
    const tells = listenerTells(), vault = vaultPicture();
    group.add(vault.group);
    group.add(tells.mesh);
    const listener = files.listener && body(toon, files.listener, 'listener', {
      // A great foe: seen through where she stands between the eye and him (light.js `see`).
      see: true, uniforms: { uRest: { value: new THREE.Vector4() }, uEars: { value: .4 }, uCracked: { value: 0 }, uOpening: { value: new THREE.Vector4(0, 0, 0, 0) } },
      head: 'varying float vGlass; varying float vSick; uniform vec4 uRest; uniform float uEars; uniform float uCracked; uniform vec4 uOpening;\n',
      vertexHead: 'attribute float _glass; attribute float _sick;\n', vertex: 'vGlass = _glass; vSick = _sick;\n',
      // Thin the glass ears over a wide area, the rest only near the hero's silhouette.
      // A hoof close to his chest can otherwise cover him even through the shared half fade.
      albedo: `if (uRest.w > 0.) {
  // Under the overhang, looking at her rather than through her: keep the
  // back and the feet solid. Only the nearer shell can cover his silhouette.
  vec3 hero = (viewMatrix * vec4(uRest.xyz, 1.)).xyz;
  vec3 shell = (viewMatrix * vec4(vAt, 1.)).xyz;
  float beyond = dot(uOpening.xz - uRest.xz, uRest.xz - cameraPosition.xz) / max(.01, length(uRest.xz - cameraPosition.xz));
  vec2 off = shell.xy * (hero.z / shell.z) - hero.xy;
  float mask = 1. - smoothstep(.86, 1.24, length(off / vec2(.69, 1.16)));
  float nearShell = mask * smoothstep(-.24, .16, shell.z - hero.z);
  float fade = mix(1., nearShell, smoothstep(-1.8, 0., beyond));
  if (hash1(floor(gl_FragCoord.xy)) < uRest.w * fade) discard;
}
if (uSee.w > 0.) {
  bool ear = vGlass > .5 || vAt.y > ${(HALL.y + 3.2).toFixed(1)};
  vec3 line = uSee.xyz - cameraPosition; float far = length(line); vec3 way = line / far;
  float along = dot(vAt - cameraPosition, way), off = length(vAt - cameraPosition - way * along) * far / max(.5, along);
  float mask = ear ? 1. - smoothstep(1.2, 1.8, off) : 1. - smoothstep(.85, 1.24, off);
  // At contact the foot can be flush with his chest. Keep the cut to his depth.
  float keep = 1. - .92 * uSee.w * mask * step(.2, along) * (1. - smoothstep(far - .2, far + .28, along));
  if (hash1(floor(gl_FragCoord.xy) + 7.) > keep) discard;
}
if (uOpening.w > 0.) {
  vec3 d = vAt - uOpening.xyz;
  float flank = 1. - smoothstep(1.7, 2.9, length(d.xz));
  float seam = abs(d.y + .12 * sin(7. * vAt.x + 5. * vAt.z) + .055 * sin(19. * vAt.z));
  float shine = .85 + .15 * cos(uTime * 9.);
  glow += vec3(.38, 1., .88) * uOpening.w * flank * shine *
    (2.4 * (1. - smoothstep(.035, .13, seam)) + .52 * (1. - smoothstep(.08, .68, seam)) + 1.8 * vSick);
}
glow += vGlass * vec3(.5, .78, 1.5) * uEars;
glow += vSick * mix(vec3(.3, .1, .46), vec3(.5, 1.4, 1.6), uCracked) * (.6 + .4 * sin(uTime * 2.1));`
    });
    // Her hall: six slim columns of slate between her two gold rings, inlaid in the floor (she walks them blind); each
    // bell crystal grows round its column's foot, wider than it, so it shows.
    // Fade a whole column between the eye and the hero. Cutting a disc out of the shaft left
    // its top hanging in the picture, as if it ran through the Listener's back.
    const cut = { uCutA: { value: new THREE.Vector3(0, -99, 0) }, uCutB: { value: new THREE.Vector3(0, -99, 0) } };
    const slate = toon({ key: 'cave-column', ash: false, uniforms: cut,
      head: 'uniform vec3 uCutA; uniform vec3 uCutB; varying float vKeep;\n',
      vertexHead: 'attribute vec2 _axis;\n',
      vertex: `vec2 line = uCutA.xz - uCutB.xz;
float t = dot(_axis - uCutB.xz, line) / max(dot(line, line), .0001);
float off = length(_axis - uCutB.xz - line * clamp(t, 0., 1.));
vKeep = 1. - smoothstep(0., .06, t) * (1. - smoothstep(1.2, 1.8, off));`,
      albedo: `if (vKeep < .001 || hash1(floor(gl_FragCoord.xy)) > vKeep) discard;
diffuseColor.rgb = vec3(.25, .25, .29) * (.85 + .3 * vnoise(vAt.xz * 2. + vAt.y * .7));` });
    const columns = new THREE.Mesh(mergeGeometries(BELLS.map(({ column: b }) => {
      const g = new THREE.CylinderGeometry(b.r * .55, b.r * .7, HALL.vault - HALL.y, 9, 1);
      const axis = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2);
      for (let i = 0; i < axis.count; i++) axis.setXY(i, b.x, b.z);
      g.setAttribute('_axis', axis);
      return g.translate(b.x, (HALL.vault + HALL.y) / 2, b.z);
    })), slate);
    columns.castShadow = columns.receiveShadow = true;
    // Faded on the line to him by its shader: the lab's depth test leaves it out as the player sees it (view.js heroSeen).
    slate.userData.sightCut = true;
    const gold = toon({ key: 'cave-rings', ash: false, albedo: 'diffuseColor.rgb = vec3(.42, .33, .16); glow = vec3(.55, .38, .1) * (.5 + .25 * sin(uTime * .6 + vAt.x));' });
    // ... and the spoke where she changes rings (listener.js SPOKE, 296°): her path across the belt of pockets.
    const spoke = 296 * Math.PI / 180, spokeGeo = new THREE.PlaneGeometry(5, .28).rotateX(-Math.PI / 2).rotateY(-spoke)
      .translate(HALL.x + Math.cos(spoke) * 9.5, HALL.y + .03, HALL.z + Math.sin(spoke) * 9.5);
    const goldRings = new THREE.Mesh(mergeGeometries([...[12, 7].map(r => new THREE.RingGeometry(r - .14, r + .14, 96).rotateX(-Math.PI / 2).translate(HALL.x, HALL.y + .03, HALL.z)), spokeGeo]), gold);
    // The eye looking in through the back of a wall must see its dark foot, not
    // the sea below the floor grid. The inner edge stays under the playable floor.
    const footing = new THREE.Mesh(new THREE.RingGeometry(HALL.r - 2, EYE_RADIUS + 10, 64)
      .rotateX(-Math.PI / 2).translate(HALL.x, HALL.y - .12, HALL.z),
    new THREE.MeshBasicMaterial({ color: 0x141526 }));
    group.add(columns, goldRings, footing);
    // The door of her hall: a slab of slate that rises out of the antechamber's floor behind him (script.js HALL_DOOR).
    const doorZ = ANTE.z0 + 1.5;
    const doorMat = toon({ key: 'cave-hall-door', ash: false, albedo: 'diffuseColor.rgb = vec3(.2, .2, .24) * (.85 + .3 * vnoise(vAt.xy * 1.5)); glow = vec3(.55, .38, .1) * .35 * step(.96, fract(vAt.x * .5));' });
    const door = new THREE.Mesh(new THREE.BoxGeometry(ANTE.x1 - ANTE.x0 + 2, 6, .8).translate((ANTE.x0 + ANTE.x1) / 2, 3, doorZ), doorMat);
    door.position.y = HALL.y - 6.5;
    door.castShadow = door.receiveShadow = true;
    group.add(door);
    // The lab's depth test counts him seen through her apart (view.js heroSeen `foe`).
    if (listener) listener.group.userData.seeThrough = true;
    if (listener) {
      // The middle legs splay over 3 m to either side at sword height. Bring the stance in
      // so the hero fighting at her flank stays visible when she kneels.
      listener.group.scale.x = .85;
      listener.searchEars = searchEars(listener);
      listener.blows = files.listener.scene.userData?.listener?.blows;
      listener.group.position.set(LISTENER_AT.x, HALL.y, LISTENER_AT.z);
      group.add(listener.group);
    }
    // The seal: a disc of crystal in the door, its charge filling it from below; open, it is gone.
    const sealMat = toon({ key: 'cave-seal', ash: false, albedo: 'diffuseColor.rgb = vec3(.34, .3, .5); glow = vec3(.32, .26, .7);' });
    const seal = new THREE.Mesh(new THREE.BoxGeometry(8, 4, .4), sealMat);
    seal.position.set(BEAM.seal.x, LAKE.y + 2, BEAM.seal.z);
    const fill = new THREE.MeshBasicMaterial({ color: 0xfff0f8, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false });
    const charge = new THREE.Mesh(new THREE.BoxGeometry(8.1, 1, .45), fill);
    charge.position.set(BEAM.seal.x, LAKE.y, BEAM.seal.z);
    group.add(seal, charge);
    // The rings of noise: flat rings on the floor, one draw for all, each fading by its own colour (additive).
    const ringMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    // A ring is a wave: a thin bright front, a faint wake behind it, and a low skirt that shows on the feet of walls.
    const front = new THREE.RingGeometry(.975, 1, 96).rotateX(-Math.PI / 2);
    const wake = new THREE.RingGeometry(.82, .975, 96).rotateX(-Math.PI / 2);
    // The wake fades inward: its inner vertices dark (the material adds colour).
    const shade = g => {
      const p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)), k = Math.max(0, Math.min(1, (r - .82) / .155)); c.set([k * .35, k * .35, k * .35], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return g;
    };
    const skirt = new THREE.CylinderGeometry(1, 1, .7, 96, 1, true).translate(0, .35, 0);
    const skirtShade = g => {
      const p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const k = 1 - p.getY(i) / .7; c.set([k * .6, k * .6, k * .6], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return g;
    };
    const frontC = new THREE.Float32BufferAttribute(new Float32Array(front.attributes.position.count * 3).fill(1), 3);
    front.setAttribute('color', frontC);
    const ringGeo = mergeGeometries([front.toNonIndexed(), shade(wake).toNonIndexed(), skirtShade(skirt).toNonIndexed()].map(g => {
      for (const name of Object.keys(g.attributes)) if (!['position', 'color'].includes(name)) g.deleteAttribute(name);
      return g;
    }));
    ringMat.vertexColors = true;
    const rings = new THREE.InstancedMesh(ringGeo, ringMat, RINGS);
    rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 3), 3);
    rings.count = 0;
    rings.frustumCulled = false;
    group.add(rings);
    const live = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    // A ring's colour: the crystal's family for a ring of the crystals, pale violet for any other noise.
    const tone = id => {
      const t = CRYSTALS.find(k => k.id === id);
      return t ? GLOW[t.family ?? 'rose'].map(x => x * .45) : [.5, .45, .8];
    };
    return {
      group,
      event(e, run) {
        if (e.type === 'nib' && e.state === 'wave') nibWave = 0;
        if (e.type === 'echoBack') dornLaugh = 0;
        // A ringer listening under his nose: the ring of how near it hears a step (1.6 m), pale; one grounded by a
        // counter rings dully on the floor (three slow rings); one that gives up or comes home shakes dust down.
        if (e.type === 'listen') { live.push({ x: e.x, z: e.z, y: land(e.x, e.z) ?? 0, r: 1.6, tick: run.tick, tone: [.35, .3, .55] }); return; }
        if (e.type === 'grounded') {
          for (let i = 0; i < 3; i++) live.push({ x: e.x, z: e.z, y: land(e.x, e.z) ?? 0, r: 2.2, tick: run.tick + i * 30, tone: [.5, .4, .25] });
          return;
        }
        if ((e.type === 'giveUp' || e.type === 'roost') && effects?.bits) {
          const top = ceilingAt(e.x, e.z) ?? (land(e.x, e.z) ?? 0) + 8;
          for (let i = 0; i < 8; i++) effects.bits.add('crumb', e.x + Math.cos(i * 2.4) * .6, top - .3, e.z + Math.sin(i * 2.4) * .6,
            { vx: 0, vy: -.3, vz: 0, size: .05, long: 2, life: 1.6, color: [.5, .48, .6], fall: 5, drag: .6, floor: (land(e.x, e.z) ?? 0) + .02 });
          return;
        }
        if (e.type !== 'heard') return;
        live.push({ x: e.x, z: e.z, y: land(e.x, e.z) ?? e.y, r: e.r, tick: run.tick, tone: tone(e.id) });
        while (live.length > RINGS) live.shift();
        // Dust from the ceiling over the noise, the more the louder.
        const top = ceilingAt(e.x, e.z);
        if (top !== null && effects?.bits) for (let i = 0, n = Math.min(14, Math.round(e.r)); i < n; i++) {
          const a = i * 2.4 + e.r, d = (i / n) * e.r * .7;
          effects.bits.add('crumb', e.x + Math.cos(a) * d, top - .3, e.z + Math.sin(a) * d,
            { vx: 0, vy: -.4, vz: 0, size: .05 + (i % 3) * .02, long: 2, life: 1.6, color: [.5, .48, .6], fall: 5, drag: .6, floor: (land(e.x, e.z) ?? 0) + .02 });
        }
      },
      reset() { live.length = 0; },
      update(run, frame) {
        const s = notes(run), dt = frame?.dt ?? 1 / 60;
        if (nib) {
          const gone = run.friends?.nib === 'gone';
          nib.group.visible = !gone;
          if (!gone) {
            if (nibWave >= 0) { nibWave += dt; nib.play('Wave', 1, true); if (nibWave > 2.4) nibWave = -1; }
            else nib.play(s?.folk?.nibWaved ? 'Peek' : 'Hide');
            nib.update(dt);
          }
        }
        if (dorn) {
          const state = run.friends?.dorn ?? 'asleep', awake = state !== 'asleep' && run.lit?.includes('cave');
          dorn.uniforms.uStill.value = awake ? 0 : 1;
          if (!awake) dorn.play('Statue');
          else if (dornLaugh >= 0) { dornLaugh += dt; dorn.play('Laugh', 1, true); if (dornLaugh > 3) dornLaugh = -1; }
          else dorn.play(state === 'helped' ? 'Idle' : s?.folk?.dorn?.asked ? 'Talk' : 'Idle');
          dorn.update(dt);
        }
        // Her hall's own things are not drawn while he is out of the cave's rooms (seen from outside a place is closed, and a
        // phone saves their draws).
        const indoor = inside(run);
        columns.visible = goldRings.visible = indoor;
        footing.visible = indoor && Math.hypot(run.hero.x - HALL.x, run.hero.z - HALL.z) < HALL.r + 1;
        vault.update(run, indoor);
        if (listener) poseListener(run, s, listener, dt, tells);
        if (listener && indoor) {
          const fade = restingFade(run, frame?.camera?.position);
          // The depth check must see the same holes as the picture. Outside
          // this fade keep the duel's separate, solid foe count unchanged.
          const rest = listener.uniforms.uRest.value;
          if ((rest.w > 0) !== (fade > 0)) {
            listener.group.traverse(o => { if (o.isMesh) o.material.userData.sightCut = fade > 0; });
          }
          rest.set(run.hero.x, run.hero.y + .9, run.hero.z, fade);
          if (fade === 1) listener.group.visible = false;
        }
        if (listener && !indoor) listener.group.visible = tells.mesh.visible = false;
        // The door rises in a second when it shuts, and sinks when the fight is over.
        door.position.y += ((s?.listener?.shut ? HALL.y - 0.05 : HALL.y - 6.5) - door.position.y) * Math.min(1, dt * 5);
        // The camera can still be in the passage when the door rises behind him.
        const behindDoor = frame?.camera && frame.camera.position.z >= doorZ - .4 && run.hero.z < doorZ;
        door.visible = indoor && !behindDoor && door.position.y > HALL.y - 6.4;
        if (frame?.camera) { cut.uCutA.value.copy(frame.camera.position); cut.uCutB.value.set(run.hero.x, run.hero.y + 1.2, run.hero.z); }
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
        hammer.visible = s?.hammer !== 'taken' && !run.powers?.hammer;
        bowl.visible = indoor && s?.listener?.mode === 'healed';
        fire.visible = bowl.visible && run.lit?.includes('cave');
        if (fire.visible) {
          chest.set(run.hero.x, run.hero.y + .84, run.hero.z);
          const h = 1.3 + .14 * Math.sin(run.tick * .19);
          fire.scale.set(.9, h, .9);
          fire.position.set(BOWL.x, HALL.y + .78 + .68 * h, BOWL.z);
          fire.rotation.y = run.tick * .025;
        }
        plug.visible = !vaultDown(run);
        shaft.visible = pool.visible = !plug.visible && indoor;
        if (shaft.visible) { const [r, g, b] = shaftColour(run); shaft.material.color.setRGB(r, g, b); pool.material.color.setRGB(r, g, b); }
        const under = run.part === 'cave' ? run.enemies.filter(e => e.type === 'digger' && (e.lift ?? 0) < -1 && e.hp > 0) : [];
        heaps.forEach((m, i) => {
          const e = under[i];
          m.visible = !!e;
          if (!e) return;
          // It swells before it bursts up (its rise's warning).
          const swell = e.move === 'rise' && e.state === 'tell' ? 1 + .9 * Math.min(1, e.stateTick / 40) : 1;
          m.position.set(e.x, e.y, e.z);
          m.scale.set(swell, swell * (1 + .15 * Math.sin(run.tick * .4)), swell);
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
          if (age < 0 || age > RING_TICKS * 3) continue;
          // It runs out fast and slows (a wave), and fades as it reaches its last metres.
          const k = 1 - (1 - Math.min(1, age / RING_TICKS)) ** 2, r = Math.max(.2, ring.r * k), fade = age < RING_TICKS ? 1.6 : 1.6 * (1 - (age - RING_TICKS) / (RING_TICKS * 2));
          rings.setMatrixAt(n, m.compose(v.set(ring.x, ring.y + .06, ring.z), q, sc.set(r, 1, r)));
          rings.setColorAt(n++, c.setRGB(ring.tone[0] * fade, ring.tone[1] * fade, ring.tone[2] * fade));
        }
        rings.count = n;
        rings.instanceMatrix.needsUpdate = true;
        if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
      }
    };
  }
};
