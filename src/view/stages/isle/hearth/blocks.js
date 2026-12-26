// The Hearth in plain blocks, from the rules' own numbers (shell.js, village.js): what one walks on and runs into, in
// flat colours, every vertex tinted by what it is. The plain picture of the part (always there, also before the full
// picture comes) and, until the village is modelled again, the full one too. One geometry, one draw; the doors that
// open and the camp fire's flame are their own, since they change.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GROUND } from '../../../../levels/isle/hearth/base.js';
import { BENCH, BRIDGE_FOOT, FIGURES, FIRE_PLACE, HOUSES, LOW_WALL, PAVING, SEATS, SQUARE, STALL, TREE, WELL } from '../../../../levels/isle/hearth/village.js';
import { BOARDS, CHESTS, DOOR_W, GARDEN, PLANK_BOARDS, LAMP, LECTERN, SHELLS, TOWER_SHELL, gardenLand } from '../../../../levels/isle/hearth/shell.js';

export const TINT = {
  paving: [.62, .58, .52], stone: [.6, .57, .52], step: [.7, .66, .6], plaster: [.86, .8, .68], roof: [.66, .36, .22],
  gable: [.8, .73, .62], wood: [.42, .28, .17], tower: [.66, .62, .56], people: [.56, .55, .54], gold: [.86, .62, .26],
  fire: [.42, .39, .36], lamp: [.95, .8, .45], map: [.5, .47, .42]
};

function tinted(g, tint) {
  if (g.index) g = g.toNonIndexed();
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal'].includes(name)) g.deleteAttribute(name);
  const data = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < data.length; i += 3) data.set(tint, i);
  g.setAttribute('_tint', new THREE.BufferAttribute(data, 3));
  return g;
}
const m4 = new THREE.Matrix4(), r4 = new THREE.Matrix4(), p4 = new THREE.Matrix4();
/** A box in a thing's frame (`a` across, `f` forward, as village.js turns it) from y0 to y1. */
function frameBox(frame, a0, a1, f0, f1, y0, y1, tint) {
  const g = new THREE.BoxGeometry(a1 - a0, Math.max(.02, y1 - y0), f1 - f0).translate((a0 + a1) / 2, (y0 + y1) / 2, (f0 + f1) / 2);
  g.applyMatrix4(r4.makeRotationY(frame.yaw)).applyMatrix4(m4.makeTranslation(frame.x, 0, frame.z));
  return tinted(g, tint);
}
/** A board as a slab .25 m thick under its plane (src/board.js frame: ahead along yaw, pitch raises the front). */
function boardSlab(b, tint, thick = .25) {
  const g = new THREE.BoxGeometry(b.hl * 2, thick, b.hw * 2).translate(0, -thick / 2, 0);
  g.applyMatrix4(p4.makeRotationZ(b.pose.pitch ?? 0)).applyMatrix4(r4.makeRotationY(-b.pose.yaw)).applyMatrix4(m4.makeTranslation(b.pose.x, b.pose.y, b.pose.z));
  return tinted(g, tint);
}
/** The two triangles of a house's gable ends under its roof, from the eaves `top` to the ridge: at its sides (a = ±),
 *  or at its front and back for a house whose gable faces the square. */
function gables(h, shell) {
  const rise = shell.ridge - shell.top, out_ = [];
  const half = h.gable ? h.w / 2 : h.d / 2, at = h.gable ? h.d / 2 - .05 : h.w / 2 - .05;
  for (const side of [-1, 1]) {
    const shape = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: .2, bevelEnabled: false }).translate(0, 0, -.1);
    // The shape's x runs along the gable's width; for a side gable it turns to run along the depth (f).
    if (!h.gable) g.applyMatrix4(r4.makeRotationY(Math.PI / 2)).applyMatrix4(m4.makeTranslation(side * at, shell.top, 0));
    else g.applyMatrix4(m4.makeTranslation(0, shell.top, side * at));
    g.applyMatrix4(r4.makeRotationY(h.yaw)).applyMatrix4(m4.makeTranslation(h.x, 0, h.z));
    out_.push(tinted(g, TINT.gable));
  }
  return out_;
}
const disc = (x, y, z, r, h, tint, n = 16) => tinted(new THREE.CylinderGeometry(r, r, h, n).translate(x, y + h / 2, z), tint);

/** Everything of the Hearth that never changes, as one geometry with `_tint`. */
export function staticBlocks() {
  const parts = [];
  // The paving of the square and its two low steps down to the ring round the fire.
  parts.push(disc(SQUARE.x, GROUND - 1, SQUARE.z, SQUARE.r, PAVING.y - GROUND + 1, TINT.paving, 48));
  for (const st of PAVING.steps) parts.push(disc(SQUARE.x, GROUND - 1.01, SQUARE.z, st.r, st.y - GROUND + 1.02, TINT.step, 48));
  for (const [i, h] of HOUSES.entries()) {
    const s = SHELLS[i];
    if (s.plinth) parts.push(frameBox(h, s.plinth.a0, s.plinth.a1, s.plinth.f0, s.plinth.f1, GROUND - 1, s.plinth.top, TINT.stone));
    for (const st of s.stairs) parts.push(frameBox(h, st.a0, st.a1, st.f0, st.f1, GROUND - 1, st.top, TINT.step));
    for (const w of s.walls) parts.push(frameBox(h, w.a - w.ha, w.a + w.ha, w.f - w.hf, w.f + w.hf, Math.max(GROUND - .5, w.low), w.high, /post/.test(w.name) ? TINT.wood : TINT.plaster));
    for (const b of s.boards) parts.push(boardSlab(b, TINT.roof));
    parts.push(...gables(h, s));
    // A room's floor inside an open house.
    if (s.door) parts.push(frameBox(h, -h.w / 2, h.w / 2, -h.d / 2, h.d / 2, GROUND - .5, s.door.base + .02, TINT.wood));
  }
  const t = TOWER_SHELL;
  parts.push(frameBox(t.frame, t.plinth.a0, t.plinth.a1, t.plinth.f0, t.plinth.f1, GROUND - 1, t.plinth.top, TINT.stone));
  for (const st of t.stairs) parts.push(frameBox(t.frame, st.a0, st.a1, st.f0, st.f1, GROUND - 1, st.top, TINT.step));
  for (const w of t.walls) parts.push(frameBox(t.frame, w.a - w.ha, w.a + w.ha, w.f - w.hf, w.f + w.hf, Math.max(GROUND - .5, w.low), w.high, TINT.tower));
  for (const b of t.boards) parts.push(boardSlab(b, TINT.tower, .4));
  for (const r of gardenLand(true)) parts.push(frameBox(GARDEN, r.a0, r.a1, r.f0, r.f1, GROUND - 1, r.top, TINT.stone));
  parts.push(disc(WELL.x, GROUND - .2, WELL.z, WELL.r, 1.1, TINT.stone));
  for (const b of PLANK_BOARDS) parts.push(boardSlab(b, TINT.wood, .2));
  parts.push(disc(TREE.x, GROUND - .5, TREE.z, TREE.r, TREE.crown.y0 + 1, TINT.wood, 8));
  parts.push(tinted(new THREE.IcosahedronGeometry(TREE.crown.r, 1).scale(1, .8, 1).translate(TREE.x, GROUND + (TREE.crown.y0 + TREE.crown.y1) / 2, TREE.z), [.36, .46, .26]));
  parts.push(frameBox(STALL, -STALL.w / 2, STALL.w / 2, -STALL.d / 2, STALL.d / 2, GROUND, GROUND + STALL.h, TINT.wood));
  for (const st of SEATS) parts.push(disc(st.x, PAVING.steps.at(-1).y - .1, st.z, st.r, st.h + .1, TINT.stone, 8));
  parts.push(disc(BRIDGE_FOOT.x, GROUND - 2, BRIDGE_FOOT.z, BRIDGE_FOOT.r, BRIDGE_FOOT.h + 2, TINT.tower, 20));
  parts.push(frameBox({ ...LOW_WALL }, -LOW_WALL.w / 2, LOW_WALL.w / 2, -LOW_WALL.d / 2, LOW_WALL.d / 2, GROUND - .2, GROUND + LOW_WALL.h, TINT.stone));
  parts.push(frameBox({ ...BENCH }, -BENCH.w / 2, BENCH.w / 2, -.25, .25, GROUND, GROUND + .6, TINT.wood));
  for (const f of FIGURES) parts.push(disc(f.x, GROUND, f.z, f.r * .8, f.tall, TINT.people, 8));
  parts.push(tinted(new THREE.TorusGeometry(FIRE_PLACE.r - .3, .3, 6, 24).rotateX(Math.PI / 2).translate(FIRE_PLACE.x, FIRE_PLACE.high - .3, FIRE_PLACE.z), TINT.fire));
  parts.push(disc(LECTERN.x, LECTERN.y, LECTERN.z, .3, 1.1, TINT.wood, 6));
  parts.push(tinted(new THREE.BoxGeometry(.35, .35, .2).translate(LAMP.x, LAMP.y, LAMP.z), TINT.lamp));
  for (const c of CHESTS) parts.push(tinted(new THREE.BoxGeometry(1, .7, .7).translate(c.x, c.y + .35, c.z), TINT.gold));
  return mergeGeometries(parts);
}

/** The doors that open, each its own geometry (hidden once open). */
export function doorBlocks() {
  return SHELLS.flatMap((s, i) => s.door ? [{ name: s.door.name, geometry: frameBox(HOUSES[i], s.door.a - DOOR_W / 2, s.door.a + DOOR_W / 2, s.door.f - .3, s.door.f, s.door.base, s.door.base + 2.2, TINT.wood) }] : []);
}

/**
 * The part's material for tinted blocks. `look`: the geometry carries `_look`, the count of fires from which each piece
 * shows (uLook: the Hearth's look now); `glow`: its colour burns (windows, lanterns).
 */
export function blockMaterial(toon, key, { look = false, lit = false, glow = false, uniforms = {} } = {}) {
  look ||= lit;
  const head = 'attribute vec3 _tint; varying vec3 vTint;\n' + (look ? 'attribute float _look; varying float vLook;\n' : '');
  // `lit`: _look names a place (1..4, MAP_QUARTERS' order) whose piece shows once its fire burns (uLit), 0 always.
  const hide = lit ? 'if (vLook > .5 && uLit[int(vLook + .5) - 1] < .5) discard;\n'
    : 'if (vLook > uLook + .5 || (vLook < -.5 && uLook > -vLook - .5)) discard;\n';
  const material = toon({ key, ash: !glow, uniforms, vertexHead: head, vertex: 'vTint = _tint;\n' + (look ? 'vLook = _look;\n' : ''),
    albedo: (look ? hide : '') + 'diffuseColor.rgb = vTint * (.9 + .15 * vnoise(vAt.xz * .7 + vAt.y));\n' + (glow ? 'glow = vTint * 1.6;\n' : '') });
  material.onBeforeCompile = (compile => shader => {
    compile(shader);
    shader.fragmentShader = 'varying vec3 vTint;\n' + (look ? 'varying float vLook; uniform float uLook; uniform float uLit[4];\n' : '') + shader.fragmentShader;
  })(material.onBeforeCompile);
  return material;
}

const withLook = (g, n) => { g.setAttribute('_look', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(n), 1)); return g; };
// The order the houses wake in: nearest the landing first, so the first lit windows face whoever comes in.
const WAKE = HOUSES.map((h, i) => [i, Math.hypot(h.x - SQUARE.x, h.z - (SQUARE.z + 16))]).sort((a, b) => a[1] - b[1]).map(([i]) => i);
const WINDOWS = [0, 3, 7, 11, 99];
/** Lit windows by the look: a pane of warm light on each house's front, more houses each fire. */
export function windowBlocks() {
  const parts = [];
  WAKE.forEach((i, rank) => {
    const h = HOUSES[i], s = SHELLS[i], look = WINDOWS.findIndex(n => rank < n);
    for (const a of h.kind === 'long' ? [-2.8, 2.8] : h.kind === 'tall' ? [-1.6, 1.6] : [1.4]) {
      parts.push(withLook(frameBox(h, a - .45, a + .45, h.d / 2 + .02, h.d / 2 + .08, s.top - h.h + 1.2, s.top - h.h + 2.2, TINT.lamp), Math.max(1, look)));
    }
  });
  return mergeGeometries(parts);
}
/** What the square gains with each fire: washing on lines (2), a market table (3), gold bunting (4). */
export function lookBlocks() {
  const parts = [];
  const line = (p, q, y, n, tint, look) => {
    for (let k = 1; k < n; k++) {
      const t = k / n, x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t, sag = y - 1.2 * 4 * t * (1 - t);
      parts.push(withLook(tinted(new THREE.BoxGeometry(.55, .7, .05).rotateY(Math.atan2(q.x - p.x, q.z - p.z) + Math.PI / 2).translate(x, sag - .35, z), tint), look));
    }
  };
  const a = SHELLS[2], b = SHELLS[3];
  line(HOUSES[2], HOUSES[3], Math.min(a.top, b.top) - .2, 7, [.92, .9, .84], 2);
  line(HOUSES[8], HOUSES[9], Math.min(SHELLS[8].top, SHELLS[9].top) - .2, 7, [.74, .5, .38], 2);
  parts.push(withLook(tinted(new THREE.BoxGeometry(2.6, .9, 1).translate(SQUARE.x + 9, GROUND + .45, SQUARE.z + 4), TINT.wood), 3));
  line({ x: SQUARE.x - 14, z: SQUARE.z - 4 }, { x: SQUARE.x + 14, z: SQUARE.z - 4 }, GROUND + 5, 14, TINT.gold, 4);
  return mergeGeometries(parts);
}
/** The grey people, each with the count of fires that wakes it: then its colours come back (warmer, old: 1; child: 2;
 *  the one with a hand at her heart: 3; the one turned away: 4). */
const WAKES = { warmer: 1, old: 1, child: 2, heart: 3, away: 4 };
const CLOTH = { warmer: [.55, .36, .24], old: [.62, .5, .3], child: [.36, .5, .32], heart: [.4, .42, .6], away: [.5, .3, .3] };
export function peopleBlocks() {
  return mergeGeometries(FIGURES.flatMap(f => {
    const body = withLook(disc(f.x, GROUND, f.z, f.r * .8, f.tall, CLOTH[f.name], 8), WAKES[f.name]);
    const stone = withLook(disc(f.x, GROUND, f.z, f.r * .8, f.tall, TINT.people, 8), -WAKES[f.name]);
    return [body, stone];
  }));
}
/** The map of the isle in the square's paving round the fire ring: a quarter for each place, gold once its fire burns
 *  (meadow south, forest west, cave east, shore north; the temple a gold dot to the north when all four burn). */
export const MAP_QUARTERS = { meadow: Math.PI / 2, forest: Math.PI, cave: 0, shore: -Math.PI / 2 };
export function mapBlocks() {
  const parts = [];
  for (const [k, [part, angle]] of Object.entries(MAP_QUARTERS).entries()) {
    const g = new THREE.RingGeometry(4.2, 7.5, 12, 1, -angle - Math.PI / 4 + .06, Math.PI / 2 - .12).rotateX(-Math.PI / 2).translate(SQUARE.x, PAVING.steps.at(-1).y + .02, SQUARE.z);
    parts.push(withLook(tinted(g, TINT.gold), k + 1));
    parts.push(withLook(tinted(g.clone().translate(0, -.01, 0), TINT.map), 0));
  }
  return mergeGeometries(parts);
}

export { BOARDS };
