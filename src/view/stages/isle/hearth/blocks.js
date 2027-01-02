// The Hearth in plain blocks, from the rules' own numbers (shell.js, village.js): what one walks on and runs into, in
// flat colours, every vertex tinted by what it is. The plain picture draws the entire village. The full picture
// uses the same blocks for the parts that have yet to be modelled.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GROUND } from '../../../../levels/isle/hearth/base.js';
import { BACK_TREES, BENCH, BRIDGE_FOOT, FIGURES, FIRE_PLACE, HOUSES, LOW_WALL, PAVING, SEATS, SQUARE, STALL, TREE, WELL, YARD_PROPS } from '../../../../levels/isle/hearth/village.js';
import { BOARDS, CHESTS, DOOR_W, GARDEN, PLANK_BOARDS, LAMP, LECTERN, SHELLS, TOWER_SHELL, gardenLand } from '../../../../levels/isle/hearth/shell.js';

export const TINT = {
  // Seen from afar in ash these read as "white boxes, not loaded" (a blind player): a cooler, darker plaster.
  paving: [.56, .53, .48], stone: [.54, .52, .48], step: [.6, .57, .52], plaster: [.68, .64, .56], roof: [.5, .3, .26],
  gable: [.64, .59, .51], wood: [.42, .28, .17], tower: [.56, .53, .49], people: [.56, .55, .54], gold: [.86, .62, .26],
  fire: [.42, .39, .36], lamp: [.95, .8, .45]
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
  const rise = Math.tan(b.pose.pitch ?? 0);
  g.applyMatrix4(p4.set(1, 0, 0, 0, rise, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1))
    .applyMatrix4(r4.makeRotationY(-b.pose.yaw)).applyMatrix4(m4.makeTranslation(b.pose.x, b.pose.y, b.pose.z));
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
export function staticBlocks({ skip = {} } = {}) {
  const parts = [];
  // The paving of the square and its two low steps down to the ring round the fire.
  if (!skip.paving) {
    parts.push(disc(SQUARE.x, GROUND - 1, SQUARE.z, SQUARE.r, PAVING.y - GROUND + 1, TINT.paving, 48));
    for (const st of PAVING.steps) parts.push(disc(SQUARE.x, GROUND - 1.01, SQUARE.z, st.r, st.y - GROUND + 1.02, TINT.step, 48));
  }
  if (!skip.houses) for (const [i, h] of HOUSES.entries()) {
    const s = SHELLS[i];
    if (s.plinth) parts.push(frameBox(h, s.plinth.a0, s.plinth.a1, s.plinth.f0, s.plinth.f1, GROUND - 1, s.plinth.top, TINT.stone));
    for (const st of s.stairs) parts.push(frameBox(h, st.a0, st.a1, st.f0, st.f1, GROUND - 1, st.top, TINT.step));
    for (const w of s.walls) parts.push(frameBox(h, w.a - w.ha, w.a + w.ha, w.f - w.hf, w.f + w.hf, Math.max(GROUND - .5, w.low), w.high, /post/.test(w.name) ? TINT.wood : TINT.plaster));
    for (const b of s.boards) parts.push(boardSlab(b, TINT.roof));
    parts.push(...gables(h, s));
    // A room's floor inside an open house.
    if (s.door) parts.push(frameBox(h, -h.w / 2, h.w / 2, -h.d / 2, h.d / 2, GROUND - .5, s.door.base + .02, TINT.wood));
  }
  if (!skip.tower) {
    const t = TOWER_SHELL;
    parts.push(frameBox(t.frame, t.plinth.a0, t.plinth.a1, t.plinth.f0, t.plinth.f1, GROUND - 1, t.plinth.top, TINT.stone));
    for (const st of t.stairs) parts.push(frameBox(t.frame, st.a0, st.a1, st.f0, st.f1, GROUND - 1, st.top, TINT.step));
    for (const w of t.walls) parts.push(frameBox(t.frame, w.a - w.ha, w.a + w.ha, w.f - w.hf, w.f + w.hf, Math.max(GROUND - .5, w.low), w.high, TINT.tower));
    for (const b of t.boards) parts.push(boardSlab(b, TINT.tower, .4));
  }
  for (const r of gardenLand(true)) parts.push(frameBox(GARDEN, r.a0, r.a1, r.f0, r.f1, GROUND - 1, r.top, TINT.stone));
  for (const b of PLANK_BOARDS) parts.push(boardSlab(b, TINT.wood, .2));
  if (!skip.props) {
    parts.push(disc(WELL.x, GROUND - .2, WELL.z, WELL.r, 1.1, TINT.stone));
    for (const { x, y = GROUND, z, r, crown } of [TREE, ...BACK_TREES]) {
      parts.push(disc(x, y - .5, z, r, crown.y0 + 1, TINT.wood, 8));
      parts.push(tinted(new THREE.IcosahedronGeometry(crown.r, 1).scale(1, .8, 1).translate(x, y + (crown.y0 + crown.y1) / 2, z), [.36, .46, .26]));
    }
    for (const p of YARD_PROPS) parts.push(frameBox(p, -p.w / 2, p.w / 2, -p.d / 2, p.d / 2, p.y - .2, p.y + p.h, TINT.wood));
    parts.push(frameBox(STALL, -STALL.w / 2, STALL.w / 2, -STALL.d / 2, STALL.d / 2, GROUND, GROUND + STALL.h, TINT.wood));
    for (const st of SEATS) parts.push(disc(st.x, PAVING.steps.at(-1).y - .1, st.z, st.r, st.h + .1, TINT.stone, 8));
    parts.push(disc(BRIDGE_FOOT.x, GROUND - 2, BRIDGE_FOOT.z, BRIDGE_FOOT.r, BRIDGE_FOOT.h + 2, TINT.tower, 20));
    parts.push(frameBox(LOW_WALL, -LOW_WALL.w / 2, LOW_WALL.w / 2, -LOW_WALL.d / 2, LOW_WALL.d / 2, GROUND - .2, GROUND + LOW_WALL.h, TINT.stone));
    parts.push(frameBox(BENCH, -BENCH.w / 2, BENCH.w / 2, -.25, .25, GROUND, GROUND + .6, TINT.wood));
    parts.push(tinted(new THREE.TorusGeometry(FIRE_PLACE.r - .3, .3, 6, 24).rotateX(Math.PI / 2).translate(FIRE_PLACE.x, FIRE_PLACE.high - .3, FIRE_PLACE.z), TINT.fire));
  }
  if (!skip.people) for (const f of FIGURES) parts.push(disc(f.x, GROUND, f.z, f.r * .8, f.tall, TINT.people, 8));
  parts.push(disc(LECTERN.x, LECTERN.y, LECTERN.z, .3, 1.1, TINT.wood, 6));
  parts.push(tinted(new THREE.BoxGeometry(.35, .35, .2).translate(LAMP.x, LAMP.y, LAMP.z), TINT.lamp));
  for (const c of CHESTS) parts.push(tinted(new THREE.BoxGeometry(1, .7, .7).translate(c.x, c.y + .35, c.z), TINT.gold));
  return mergeGeometries(parts);
}

/** The geometry for each door, in closed position. */
export function doorBlocks() {
  return SHELLS.flatMap(({ door }, i) => {
    if (!door) return [];
    const { name, a, f, base } = door, h = HOUSES[i], left = a - DOOR_W / 2, right = a + DOOR_W / 2;
    const leaf = frameBox(h, left, right, f - .3, f, base, base + 2.2, TINT.wood);
    // Each plank door fits inside its stone surround and leaves it when the gate opens.
    const pieces = [leaf], plank = DOOR_W / 6;
    for (let j = 0; j < 6; j++) {
      const x = left + j * plank, tint = j % 3 === 1 ? [.43, .23, .12] : [.36, .185, .10];
      pieces.push(frameBox(h, x + .014, x + plank - .014, f - .004, f + .014, base + .025, base + 2.177, tint));
    }
    for (const y of [.29, 1.64]) {
      pieces.push(frameBox(h, left + .09, right - .09, f + .012, f + .051, base + y, base + y + .15, [.30, .155, .09]));
    }
    pieces.push(frameBox(h, right - .24, right - .115, f + .016, f + .095, base + .99, base + 1.12, [.60, .36, .12]));
    return [{ name, geometry: mergeGeometries(pieces) }];
  });
}

/** The part's material for tinted blocks. */
export function blockMaterial(toon, key, { vertexHead = '', ...options } = {}) {
  return toon({ key, vertexHead: 'attribute vec3 _tint;\n' + vertexHead, head: 'varying vec3 vTint;', vertex: 'vTint = _tint;',
    albedo: 'diffuseColor.rgb = vTint * (.9 + .15 * vnoise(vAt.xz * .7 + vAt.y));', ...options });
}

/** The count of fires that wakes each villager. */
export { WAKES } from '../../../../levels/isle/hearth/village.js';
/** The map's bearings, shared with the inlaid coastline in tools/hearth.py. */
export const MAP_QUARTERS = { meadow: Math.PI / 2, forest: Math.PI, cave: 0, shore: -Math.PI / 2 };

export { BOARDS };
