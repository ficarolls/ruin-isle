// The Hearth in plain blocks, from the rules' own numbers (shell.js, village.js): what one walks on and runs into, in
// flat colours, every vertex tinted by what it is. The plain picture of the part (always there, also before the full
// picture comes) and, until the village is modelled again, the full one too. One geometry, one draw; the doors that
// open and the camp fire's flame are their own, since they change.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GROUND } from '../../../../levels/isle/hearth/base.js';
import { BENCH, FIGURES, FIRE_PLACE, HOUSES, LOW_WALL, SQUARE, WELL } from '../../../../levels/isle/hearth/village.js';
import { BOARDS, CHESTS, DOOR_W, GARDEN, LAMP, LECTERN, SHELLS, TOWER_SHELL, gardenLand } from '../../../../levels/isle/hearth/shell.js';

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
/** The triangle of a gable end under the roof: at the house's side `a`, from the eaves `top` to the ridge. */
function gable(h, shell, side) {
  const hd = h.d / 2, a = side * (h.w / 2 - .05), rise = shell.ridge - shell.top;
  const shape = new THREE.Shape([new THREE.Vector2(-hd, 0), new THREE.Vector2(hd, 0), new THREE.Vector2(0, rise)]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: .2, bevelEnabled: false }).translate(0, 0, -.1);
  // The shape's x runs along the house's depth (f), its depth across (a).
  g.applyMatrix4(r4.makeRotationY(Math.PI / 2)).applyMatrix4(m4.makeTranslation(a, shell.top, 0));
  g.applyMatrix4(r4.makeRotationY(h.yaw)).applyMatrix4(m4.makeTranslation(h.x, 0, h.z));
  return tinted(g, TINT.gable);
}
const disc = (x, y, z, r, h, tint, n = 16) => tinted(new THREE.CylinderGeometry(r, r, h, n).translate(x, y + h / 2, z), tint);

/** Everything of the Hearth that never changes, as one geometry with `_tint`. */
export function staticBlocks() {
  const parts = [];
  // The paving of the square, a hair over the ground.
  parts.push(disc(SQUARE.x, GROUND - .3, SQUARE.z, SQUARE.r, .45, TINT.paving, 48));
  for (const [i, h] of HOUSES.entries()) {
    const s = SHELLS[i];
    if (s.plinth) parts.push(frameBox(h, s.plinth.a0, s.plinth.a1, s.plinth.f0, s.plinth.f1, GROUND - 1, s.plinth.top, TINT.stone));
    for (const st of s.stairs) parts.push(frameBox(h, st.a0, st.a1, st.f0, st.f1, GROUND - 1, st.top, TINT.step));
    for (const w of s.walls) parts.push(frameBox(h, w.a - w.ha, w.a + w.ha, w.f - w.hf, w.f + w.hf, Math.max(GROUND - .5, w.low), w.high, /post/.test(w.name) ? TINT.wood : TINT.plaster));
    for (const b of s.boards) parts.push(boardSlab(b, TINT.roof));
    parts.push(gable(h, s, -1), gable(h, s, 1));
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

/** The part's material for tinted blocks. */
export function blockMaterial(toon, key) {
  const material = toon({ key, vertexHead: 'attribute vec3 _tint; varying vec3 vTint;\n', vertex: 'vTint = _tint;\n', albedo: 'diffuseColor.rgb = vTint * (.9 + .15 * vnoise(vAt.xz * .7 + vAt.y));\n' });
  material.onBeforeCompile = (compile => shader => { compile(shader); shader.fragmentShader = 'varying vec3 vTint;\n' + shader.fragmentShader; })(material.onBeforeCompile);
  return material;
}

export { BOARDS };
