// The wreck coast's picture (isle-shore), its blocks: the land of the rules drawn from the very GRID they walk (the
// beach, the bars, the field, the gut, the reef, the hole, the hall, the rocks), the decks of the wrecks, the tower and
// its three bells, the floater where the rules have it each tick; the isle's one sea carries the tide (water.js); the
// sand is dark and shining where the water has just been and dries behind it. The full picture (step C) replaces
// the blocks; the water, the bells and the floater stay.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeFires } from '../../vigil/fire.js';
import { SPOTS, BOUNDS, CROWN, FLOATER, FLOATER_AT, GRID, GUT, HALL, HOLE, LEDGE, MAST, RAMPS, REEF, RING, RUNNEL, TOWER, TRENCH, fineAt, land, rawLand, pondAt, rampAt, ringCorner } from '../../../../levels/isle/shore/land.js';
import { BELLS, FIXED, RAMP_RUN, floaterPose, notesOf, rampPose } from '../../../../levels/isle/shore/index.js';
import { SECOND, TIMES, keepTide, levels, stage, step as stepTide } from '../../../../levels/isle/shore/tide.js';
const TIMES_WARN = TIMES.warn;
import { CHAINS, MASTS, RAILS, RIBS, STUMPS } from '../../../../levels/isle/shore/wrecks.js';
import { makeCrest, makeDepthTexture, seaGrid, tide, tideSea, TIDE } from './water.js';
import { MOUTH } from '../../../../levels/isle/shore/mouth.js';
import { MIST } from '../../../../levels/isle/shore/script.js';
import { CENTER, WRECKS, inset, rise } from '../../../../levels/isle/shore/narrow.js';
import { TIDE_HITS } from '../../../../levels/isle/shore/tide-guardian.js';
import { shoreFolk } from './folk.js';
import { BEACH_PATH } from '../trail.js';
import { strandRock } from './headlands.js';
import { makeMotherTide } from './mother.js';

export function syncWallHead(out, fight, frame) {
  out.set(0, 0, 0, 0);
  const bone = frame.heroBones?.mixamorigHead;
  if (!bone || !frame.hero || fight?.state !== 'on' || fight.part !== 1) return;
  const x = frame.hero.x - CENTER.x;
  const room = CENTER.x - TRENCH.x0 - inset(fight) - Math.abs(x);
  const weight = rise(fight) * (1 - THREE.MathUtils.smoothstep(room, .36, .82));
  if (!weight) return;
  // The mixer has sampled this pose. The renderer hasn't yet updated its ancestors.
  bone.updateWorldMatrix(true, false);
  const m = bone.matrixWorld.elements;
  out.set(m[12], m[13], m[14], Math.sign(x) * weight);
}

function alongBank(run, eye, at) {
  const smooth = THREE.MathUtils.smoothstep;
  const side = Math.sign(eye.x - CENTER.x);
  const distance = Math.abs(eye.x - CENTER.x);
  const f = run.story.fight;
  const half = CENTER.x - TRENCH.x0 - inset(f);
  const over = distance - (half - .7);
  if (over <= -.3) return;
  // C1 rounded positive part on a 60 cm shoulder. Both ends have the
  // derivative of the adjoining segment. No history or shift of the pivot.
  const push = over >= .3 ? over : (over + .3) ** 2 / 1.2;
  const room = Math.hypot(at.x - eye.x, at.z - eye.z);
  const along = Math.abs(at.z - eye.z) / Math.max(.001, room);
  const blend = smooth(along, .70, .94) * (1 - smooth(distance, half + .75, half + 2.4))
    * smooth(room, 2., 4.) * smooth(f.closed, .65, 1.);
  const dx = -side * blend * push;
  eye.x += dx;
  at.x += dx;
}

/** The colours of the blocks, in the plain pictures' range (the ash takes most of their colour; the colour wave of the
 * shore's fire, when it comes, wakes them). The sea floor's own ground (dark, wet, rippled) is the shader's (FLOOR). */
const TINT = { sand: [.44, .41, .35], floor: [.3, .29, .3], reef: [.33, .31, .32], coral: [.4, .38, .39], rock: [.31, .3, .31],
  gut: [.12, .14, .16], deck: [.3, .26, .22], bell: [.42, .33, .2], floater: [.34, .3, .26], crown: [.29, .28, .31],
  hull: [.19, .17, .16], rope: [.42, .39, .32], iron: [.14, .13, .13] };

/** Which tint a corner of the land takes, by its height and place. */
const roleAt = (x, y, z) => y > 4.5 ? 'rock' : y > -.2 ? 'sand' : y > -3 ? 'floor' : y < -10 ? 'gut'
  : Math.abs(x - HOLE.x) < 9 && Math.abs(z - HOLE.z) < 9 ? 'coral' : 'reef';

/** The land as the rules walk it: GRID's own corners and triangles, 2 m and half a metre where the rules are fine. */
export function landGeometry(distant = false) {
  const parts = [];
  const cells = (x0, x1, z0, z1, step, skip, extraX = [], extraZ = []) => {
    const axis = (a, b, extra) => {
      const points = Array.from({ length: Math.round((b - a) / step) + 1 }, (_, i) => a + i * step);
      return extra.length ? [...new Set([...points, ...extra])].sort((a, b) => a - b) : points;
    };
    const xs = axis(x0, x1, extraX), zs = axis(z0, z1, extraZ);
    const nx = xs.length - 1, nz = zs.length - 1, pos = [], tint = [], pond = [], index = [];
    const put = (x, z) => {
      // At the last grid line land() looks into the next (outside) cell.
      // Read its inside edge, including the extra distant skyline vertices.
      let y;
      if (x === BOUNDS.x1) y = rawLand(x, z);
      else if (z === BOUNDS.z1) {
        const left = Math.floor(x / GRID.step) * GRID.step;
        y = THREE.MathUtils.lerp(rawLand(left, z), rawLand(left + GRID.step, z), (x - left) / GRID.step);
      } else y = land(x, z) ?? -20;
      pos.push(x, y, z);
      pond.push(pondAt(x, z) ?? -99);
      tint.push(...TINT[roleAt(x, y, z)]);
      return pos.length / 3 - 1;
    };
    for (const z of zs) for (const x of xs) put(x, z);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
      if (skip?.(cx, cz)) continue;
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      // The rules' triangles: (a, b, c) where u + v <= 1, then (d, c, b) (land.js triangle).
      index.push(a, c, b);
      let left = c;
      if (distant && j === nz - 1) {
        // Keep the two-metre join even where the interior uses six metres.
        for (let x = (Math.floor(xs[i] / GRID.step) + 1) * GRID.step; x < xs[i + 1]; x += GRID.step) {
          const next = put(x, z1);
          index.push(b, left, next);
          left = next;
        }
      }
      index.push(b, left, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('_tint', new THREE.Float32BufferAttribute(tint, 3));
    g.setAttribute('_pond', new THREE.Float32BufferAttribute(pond, 1));
    g.setIndex(index);
    g.computeVertexNormals();
    parts.push(g.toNonIndexed());
  };
  // Beyond the Hearth's north bank use every third corner. Keep the skyline
  // and the tower in the same draw as the rocks, with the same fire and tide.
  if (distant) {
    // The cliff has a vertical half-metre lip. Keep both sides of it or the
    // Crown turns into a slope just as it comes into view over the roofs.
    const edges = (a, b) => [a - 1, a - .5, a, a + .5, b - .5, b, b + .5, b + 1];
    const stair = RAMPS.find(r => r.to === TOWER.deck);
    cells(BOUNDS.x0, BOUNDS.x1, BOUNDS.z0, BOUNDS.z1, GRID.step * 3, null,
      [...edges(CROWN.x0, CROWN.x1), ...edges(stair.x0, stair.x1), TOWER.x, LEDGE.x0, -152, 152],
      [...edges(CROWN.z0, CROWN.z1), ...edges(stair.z0, stair.z1), LEDGE.z1, TOWER.z, -356, -352, -340]);
    const marks = thingsGeometry(true);
    marks.setAttribute('_pond', new THREE.BufferAttribute(new Float32Array(marks.attributes.position.count).fill(-99), 1));
    return mergeGeometries([...parts, strandRock(facets, true), marks]);
  }
  // The coarse grid, leaving out the fine boxes, and each fine box on its own.
  const S = GRID.step, ringed = (x, z) => Math.hypot(x - RING.x, z - RING.z) < RING.skip;
  cells(BOUNDS.x0, BOUNDS.x1, BOUNDS.z0, BOUNDS.z1, S, (x, z) => !!fineAt(x, z) || ringed(x, z));
  for (const F of GRID.fine) cells(F.x0, F.x1, F.z0, F.z1, F.step, ringed);
  // The ring round the hole (land.js RING): its corners on circles, its two triangles per cell as the rules walk them.
  // Its outer rings sit 2 cm under the squares that overlap them, so the two never fight.
  {
    const pos = [], tint = [], pond = [], n = RING.r / RING.dr;
    const put = c => {
      const y = c.y - (Math.hypot(c.x - RING.x, c.z - RING.z) > RING.skip - .4 ? .02 : 0);
      pos.push(c.x, y, c.z); tint.push(...TINT[roleAt(c.x, c.y, c.z)]); pond.push(pondAt(c.x, c.z) ?? -99);
    };
    for (let ri = 0; ri < n; ri++) for (let si = 0; si < RING.seg; si++) {
      const p00 = ringCorner(ri, si), p10 = ringCorner(ri + 1, si), p01 = ringCorner(ri, si + 1), p11 = ringCorner(ri + 1, si + 1);
      // Wound to face up: the angle runs clockwise seen from above on x/z.
      for (const c of [p00, p01, p10, p11, p10, p01]) put(c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('_tint', new THREE.Float32BufferAttribute(tint, 3));
    g.setAttribute('_pond', new THREE.Float32BufferAttribute(pond, 1));
    g.computeVertexNormals();
    parts.push(g);
  }
  parts.push(strandRock(facets));
  return mergeGeometries(parts);
}

/** A box of one tint, as the plain pictures' blocks. */
function block(x0, x1, y0, y1, z0, z1, colour) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).toNonIndexed();
  const n = g.attributes.position.count, t = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) t.set(colour, i * 3);
  g.deleteAttribute('uv');
  g.setAttribute('_tint', new THREE.BufferAttribute(t, 3));
  return g;
}

/** A wreck's body under its deck: planks on top, a dark hull below, drawn in toward the keel. */
function hullParts(p) {
  return [block(p.x0, p.x1, p.top - .3, p.top, p.z0, p.z1, TINT.deck),
    block(p.x0 + .2, p.x1 - .2, p.top - 2.2, p.top - .3, p.z0 + .1, p.z1 - .1, TINT.hull),
    block(p.x0 + 1.2, p.x1 - 1.6, -6, p.top - 2.2, p.z0 + .7, p.z1 - .7, TINT.hull)];
}

/** The wrecks' ribs, masts and chains (wrecks.js), as the rules have their feet. */
function wreckParts(distant = false) {
  const parts = [];
  for (const r of RIBS) {
    const foot = z => land(r.x, z) ?? -2, mid = (r.z0 + r.z1) / 2;
    for (const [z, out] of [[r.z0, -1], [r.z1, 1]]) {
      const y0 = foot(z) - .3, y1 = foot(z) + r.tall;
      // Each side bows out a little and draws in at its top.
      const bow = [r.x, (y0 + y1) / 2, z + out * .45];
      parts.push(beam([r.x, y0, z], bow, .3, TINT.hull), beam(bow, [r.x, y1, z - out * .25], .26, TINT.hull));
    }
    if (r.whole) {
      const y = Math.min(foot(r.z0), foot(r.z1)) + r.tall;
      parts.push(beam([r.x, y, r.z0 + .25], [r.x, y + .7, mid], .24, TINT.hull), beam([r.x, y + .7, mid], [r.x, y, r.z1 - .25], .24, TINT.hull));
    }
  }
  for (const m of MASTS) {
    const d = Math.hypot(m.dx, m.dz), ax = m.dx / d, az = m.dz / d, s = Math.sin(m.lean), c = Math.cos(m.lean);
    const at = k => [m.x + ax * s * m.long * k, m.y + c * m.long * k, m.z + az * s * m.long * k];
    parts.push(beam([m.x, m.y - .2, m.z], at(1), .34, TINT.deck));
    // Its yard across at two thirds, and a rope hanging from its tip to the deck.
    const y = at(.7), half = m.long * .24;
    parts.push(beam([y[0] - az * half, y[1], y[2] + ax * half], [y[0] + az * half, y[1] - .3, y[2] - ax * half], .2, TINT.deck));
    parts.push(beam(at(1), [m.x - ax * 1.6, m.y + .1, m.z - az * 1.6], .05, TINT.rope));
  }
  // The ways up (land.js RAMPS) dressed as ways: slats across them on their slope, stringers, posts and a rope each
  // side, so a way up reads from the sand and not as more of the rock.
  for (const r of RAMPS) {
    const alongZ = r.along === 'z', len = alongZ ? r.z1 - r.z0 : r.x1 - r.x0, n = Math.max(2, Math.round(len / .42));
    const at = (u, v, lift = 0) => {
      const x = alongZ ? r.x0 + v * (r.x1 - r.x0) : r.x0 + u * len, z = alongZ ? r.z1 - u * len : r.z0 + v * (r.z1 - r.z0);
      return [x, (rampAt(Math.min(Math.max(x, r.x0 + .01), r.x1 - .01), Math.min(Math.max(z, r.z0 + .01), r.z1 - .01)) ?? r.from) + lift, z];
    };
    for (let i = 0; i < n; i++) { const u = (i + .5) / n; parts.push(beam(at(u, .04, .05), at(u, .96, .05), .11, TINT.floater)); }
    for (const v of [0, 1]) {
      parts.push(beam(at(0, v, 0), at(1, v, 0), .16, TINT.deck));
      const posts = Math.max(2, Math.round(len / 1.8) + 1);
      for (let k = 0; k < posts; k++) { const u = k / (posts - 1), f = at(u, v, 0); parts.push(beam(f, [f[0], f[1] + .8, f[2]], .12, TINT.deck)); }
      parts.push(beam(at(0, v, .75), at(1, v, .75), .05, TINT.rope));
    }
  }
  // The rails round the tower's deck (wrecks.js RAILS: walls in the rules), posts and a rope at the deck's height.
  for (const [x0, z0, x1, z1] of RAILS.slice(0, 4)) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(len / 1.8) + 1), y = TOWER.deck;
    let last;
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1), x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u;
      parts.push(beam([x, y - .05, z], [x, y + .89, z], .146, TINT.hull),
        block(x - .093, x + .093, y + .85, y + .93, z - .093, z + .093, BRONZE),
        block(x - .086, x + .086, y + .66, y + .79, z - .086, z + .086, TINT.rope));
      const ring = [x, y + .74, z];
      if (last) {
        const dip = [(last[0] + x) / 2, y + .61, (last[2] + z) / 2];
        parts.push(beam(last, dip, .055, TINT.rope), beam(dip, ring, .055, TINT.rope));
      }
      last = ring;
    }
  }
  for (const st of STUMPS) {
    const y0 = (land(st.x, st.z) ?? -2) - .4, y1 = y0 + .4 + st.tall;
    parts.push(beam([st.x, y0, st.z], [st.x + .05, y1, st.z + .03], .32, TINT.deck));
  }
  // One plank of the old bridge still hangs from its south stump into the chasm.
  parts.push(beam([-15.6, (land(-15.6, -399.3) ?? -2) + 1.6, -399.3], [-16.4, -8.5, -401.2], .5, TINT.floater));
  if (distant) return parts;
  // A low broken edge of stones along the gut's south lip near the old bridge (the kerb is out): it reads as an edge.
  for (let x = -40; x <= 16; x += 1.7) {
    if (Math.abs(x + 12) < 4.2) continue;
    const k = Math.abs(Math.sin(x * 12.9898) * 43758.5) % 1, y = land(x, -399.6) ?? -2;
    parts.push(block(x - .35 - k * .2, x + .35 + k * .2, y - .2, y + .12 + k * .18, -399.95, -399.3 - k * .3, TINT.rock));
  }
  for (const ch of CHAINS) {
    const { from, anchor } = ch, foot = land(anchor.x, anchor.z) ?? -2, n = 16;
    const pt = k => [from.x + (anchor.x - from.x) * k, from.y + (foot + 1.5 - from.y) * k - Math.sin(Math.PI * k) * .8, from.z + (anchor.z - from.z) * k];
    for (let k = 0; k < n; k++) parts.push(beam(pt(k / n), pt((k + .85) / n), k % 2 ? .1 : .16, TINT.iron));
    // The anchor: its shank leaning, its two arms in the sand, a stock across its top.
    const top = [anchor.x + .2, foot + 1.6, anchor.z], base = [anchor.x - .1, foot + .1, anchor.z];
    parts.push(beam(base, top, .2, TINT.iron));
    parts.push(beam(base, [anchor.x - .9, foot + .7, anchor.z + .3], .18, TINT.iron), beam(base, [anchor.x + .7, foot + .75, anchor.z - .4], .18, TINT.iron));
    parts.push(beam([top[0], top[1] - .15, top[2] - .7], [top[0], top[1] - .15, top[2] + .7], .14, TINT.iron));
  }
  return parts;
}

/** Salt-worn flags. The cuts, the light on the bevel and the dark grout are
 * all in the same mesh as the tower. The top stays on the deck's plane. */
function paving(deck) {
  const tris = [], colours = [], y = deck.top;
  const add = (a, b, c, tint) => { tris.push([a, b, c]); colours.push(tint); };
  const row = (deck.z1 - deck.z0) / 6;
  for (let j = 0; j < 6; j++) {
    const z = deck.z0 + j * row;
    let x = deck.x0;
    for (let i = 0; x < deck.x1; i++) {
      const seed = i * 2.3 + j * 17.7;
      let end = x + (i || j % 2 ? 1.34 : .72) + .19 * Math.sin(seed);
      if (end > deck.x1 - .41) end = deck.x1;
      const tint = [.35, .31, .29].map(t => t * (.92 + .21 * Math.cos(seed + 3)));
      const rim = [[0,.09],[0,.94],[.05,1],[.95,1],[1,.9],[1,.06],[.96,0],[.03,0]];
      const edge = (u, v, inset) => [x + inset + (end - x - 2 * inset) * u, y + inset - .041, z + inset + (row - 2 * inset) * v];
      const top = rim.map(([u,w]) => edge(u, w, .041));
      const base = rim.map(([u,w]) => edge(u, w, .009));
      for (let k = 0; k < rim.length; k++) {
        const m = (k + 1) % rim.length;
        const bevel = tint.map(t => t * (.9 + .35 * Math.cos(k * 1.7)));
        add(base[k], base[m], top[k], bevel);
        add(top[k], base[m], top[m], bevel);
        if (k > 0 && m) add(top[0], top[k], top[m], tint);
      }
      x = end;
    }
  }
  // Sea thrift in the mortar under the rail. Fold the leaves along their
  // midrib so one side catches the sunset, the other stays in shade.
  for (const [u,w,scale] of [[.16,.26,1.2],[1.27,.08,.7],[.08,2.5,1],[4.58,.11,.7],[6.37,3.88,1.1],[8.73,.17,1.25],[8.76,3.78,.9]]) {
    const x = deck.x0 + u, z = deck.z0 + w;
    for (let i = 0; i < 28; i++) {
      const turn = i * 2.4 + u, dx = Math.cos(turn), dz = Math.sin(turn);
      const reach = scale * (.18 + .24 * (.5 + .5 * Math.cos(i * 3.7)));
      const lift = scale * (.1 + .13 * Math.sin(i * 1.06) ** 2);
      const point = (p, up, side) => [x + p * dx - side * dz, y + up, z + p * dz + side * dx];
      const foot = point(.06, -.02, 0), bud = point(reach, lift, 0), bend = point(reach * .64, lift * .91, 0);
      for (const side of [-1,1]) {
        const edge = point(reach * .68, lift * .61, .057 * side);
        const green = side > 0 ? [.22,.37,.083] : [.077,.169,.053];
        const a = side > 0 ? foot : bud, b = side > 0 ? bud : foot;
        add(a, edge, bend, green);
        add(bend, edge, b, i % 3 ? green : [.44,.52,.135]);
      }
      if (i % 5) continue;
      const tip = point(reach * .6, lift + scale * .14, 0), neck = point(reach * .6, lift + scale * .058, 0);
      const petal = k => point(reach * .6 + .047 * Math.cos(k), lift + scale * .1, .047 * Math.sin(k));
      for (let j = 0; j < 5; j++) {
        const a = petal(j * 2 * Math.PI / 5), b = petal((j + 1) * 2 * Math.PI / 5);
        add(tip, b, a, [.82,.31,.25]);
        add(neck, a, b, [.57,.116,.106]);
      }
      add(foot, neck, point(.09, 0, .03), [.23,.34,.087]);
      add(foot, point(.09, 0, .03), neck, [.23,.34,.087]);
    }
  }
  const pieces = [block(deck.x0, deck.x1, deck.low, y - .035, deck.z0, deck.z1, TINT.gut), facets(tris, colours)];
  // A staggered bond on the exposed faces. Only a few centimetres of
  // relief, under the flags, clear of the walk and the stair.
  const course = (y - deck.low - .035) / 5;
  for (let j = 0; j < 5; j++) {
    const foot = deck.low + course * j;
    for (const side of [-1, 1]) for (const across of [true, false]) {
      const span = across ? deck.x1 - deck.x0 : deck.z1 - deck.z0;
      const wall = across ? (side < 0 ? deck.z0 : deck.z1) : (side < 0 ? deck.x0 : deck.x1);
      let start = 0;
      while (start < span) {
        let end = start + (start || j % 2 ? 1.47 : .76);
        if (end > span - .5) end = span;
        const tone = .94 + .2 * Math.cos(start * 4 + j * 3.6 + side);
        const tint = [.27 * tone, .23 * tone, .215 * tone];
        const edge = wall + side * .065 * tone;
        const low = Math.min(edge, wall), high = Math.max(edge, wall);
        const a = start + .018, b = end - .018, top = foot + course - .026;
        pieces.push(across ? block(deck.x0 + a, deck.x0 + b, foot, top, low, high, tint)
          : block(low, high, foot, top, deck.z0 + a, deck.z0 + b, tint));
        start = end;
      }
    }
  }
  return pieces;
}

function thingsGeometry(distant = false) {
  const parts = FIXED.filter(p => p.name !== 'vault').flatMap(p => {
    if (!distant && p.name === 'tower-deck') return paving(p);
    if (WRECK_NAMES.has(p.name)) return hullParts(p);
    return [block(p.x0, p.x1, Math.max(p.low, -6), p.top, p.z0, p.z1, TINT.deck)];
  });
  parts.push(...wreckParts(distant));
  if (distant) {
    parts.push(frameGeometry(), block(MAST.x - .3, MAST.x + .3, MAST.nest, MAST.nest + 9, MAST.z - .3, MAST.z + .3, TINT.deck));
    for (const b of Object.values(BELLS)) parts.push(block(b.x - b.r, b.x + b.r, b.low, b.high, b.z - b.r, b.z + b.r, BRONZE));
    return mergeGeometries(parts);
  }
  // The nest and its rigging follow the reef's own sloping walk.
  const mastX = MAST.x, footZ = MAST.z + 18, height = MAST.nest - REEF.y, span = 18 - MAST.half;
  const rung = (side, t, lift) => [mastX + side * 1.06, REEF.y + t * height + lift, footZ - t * span];
  for (let i = 0; i <= 34; i++) {
    const t = i / 34;
    parts.push(beam(rung(-1, t, .015), rung(1, t, .015), .12, i % 3 ? TINT.deck : TINT.hull));
  }
  for (const side of [-1, 1]) {
    for (const lift of [0, .83]) parts.push(beam(rung(side, 0, lift), rung(side, 1, lift), .095, TINT.rope));
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      parts.push(beam(rung(side, t, -.1), rung(side, t, .94), .14, TINT.hull));
    }
    const at = (z, y) => [mastX + side * MAST.half, MAST.nest + y, MAST.z + z];
    parts.push(beam(at(-2.5, .8), at(2.5, .8), .14, TINT.rope));
    for (const z of [-2.5, 0, 2.5]) parts.push(beam(at(z, -.4), at(z, .92), .2, TINT.hull));
    parts.push(beam(at(2.5, .8), [mastX, MAST.nest + 6.8, MAST.z], .095, TINT.rope));
  }
  parts.push(beam([mastX, MAST.nest + 6, MAST.z - 3], [mastX, MAST.nest + 7, MAST.z + 3], .24, TINT.hull));
  parts.push(block(MAST.x - .3, MAST.x + .3, MAST.nest, MAST.nest + 9, MAST.z - .3, MAST.z + .3, TINT.deck));
  // A bronze rim on basalt at the very point where the story accepts the light.
  const { x, y, z } = SPOTS.bowl;
  const bowl = (colour, profile) => {
    const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 16).toNonIndexed();
    g.translate(x, y, z);
    const t = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < t.length; i += 3) t.set(colour, i);
    g.deleteAttribute('uv');
    g.setAttribute('_tint', new THREE.BufferAttribute(t, 3));
    parts.push(g);
  };
  bowl(TINT.crown, [[1.25, 0], [1.24, .18], [.72, .22], [.48, .48], [.89, .73], [1, .96], [.82, .96], [.61, .71], [0, .66]]);
  bowl(BRONZE, [[.56, .45], [.56, .53], [1, .83], [1.04, 1], [.84, 1], [.8, .9]]);
  return mergeGeometries(parts);
}

// Paint the wet thread along the same bends as the depression in the reef.
const channel = RUNNEL.flatMap(line => line.slice(1).map(([x,z], i) => {
  const [a,b] = line[i], dx = x - a, dz = z - b;
  return `{
    vec2 delta = pXZ - vec2(${a}.,${b}.), span = vec2(${dx}.,${dz}.);
    bankD = min(bankD, length(delta - span * clamp(dot(delta,span) / dot(span,span),0.,1.)));
  }`;
})).join('\n');

/**
 * The ground's light. Above the sea's own line, the beach: pale, dry. At that line, a band of weed and shells: how high
 * the water comes before any bell. Below it, the sea floor: another ground, dark, wet, rippled, the water standing in
 * its long hollows and in the runnel along the way (land.js: their edges are the ground's), holding the sky. Under the
 * water now, dark; on sand the water left lately, dark and drying.
 */
const FLOOR = /* glsl */`
// At the turn he can land almost flush with the east cliff. Let only its near edge give way over his cloak.
if (vAt.x >= ${TRENCH.x1}. && uCutHero.x > ${TRENCH.x1 - 1}. && uCutHero.x <= ${TRENCH.x1}. &&
    uCutHero.z < ${LEDGE.z1}. && uCutHero.z > ${TRENCH.z1}. && vAt.y > uCutHero.y - .95) {
  vec3 ray = normalize(vAt - cameraPosition), toHero = uCutHero - cameraPosition;
  float depth = dot(toHero, ray);
  vec3 gap = toHero - ray * depth;
  if (length(vAt - cameraPosition) < depth && hash1(floor(gl_FragCoord.xy)) > smoothstep(.5, .95, length(gap * vec3(1., .55, 1.)))) discard;
}
float top = smoothstep(.55, .9, vN.y);
diffuseColor.rgb = vTint * mix(.86, 1.04, top);
vec2 pXZ = vAt.xz;
float level = tideLevel(pXZ);
float under = 1. - smoothstep(level - .05, level + .05, vAt.y);
float n1 = vnoise(pXZ * .09), n2 = vnoise(pXZ * .37 + 7.);
// The sea's own line, a little ragged.
float strand = .2 + (n1 - .5) * .22;
float seaFloor = (1. - smoothstep(strand - .25, strand - .05, vAt.y)) * tideMask(pXZ);
float level0 = smoothstep(.8, .96, vN.y);
// Ripples of sand on the floor, bent by the currents.
float rip = sin(dot(pXZ, vec2(.82, .57)) * 2.3 + n1 * 10. + n2 * 2.) * .5 + .5;
vec3 wetGround = vec3(.095, .092, .132) * mix(.8, 1.12, rip * level0) * mix(.9, 1.08, n2);
diffuseColor.rgb = mix(diffuseColor.rgb, wetGround, seaFloor);
// The gut, a chasm: its lips pale and broken, its walls dark rock in layers, and while the sea runs out of the bay,
// water falling over both lips into it.
float inGut = step(${(GUT.x0).toFixed(1)}, pXZ.x) * step(pXZ.x, ${(GUT.x1).toFixed(1)}) * step(${(GUT.z0 - 6).toFixed(1)}, pXZ.y) * step(pXZ.y, ${(GUT.z1 + 4).toFixed(1)});
float lipD = min(abs(pXZ.y - ${GUT.z1.toFixed(1)}), abs(pXZ.y - ${GUT.z0.toFixed(1)}));
float lip = inGut * (1. - smoothstep(.6, 2.2, lipD + (vnoise(pXZ * .7) - .5) * 1.6)) * top * step(-7., vAt.y);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.4, .385, .36) * (.82 + .3 * vnoise(pXZ * 1.4 + 5.)), lip * .9);
float cliff = inGut * (1. - smoothstep(.35, .6, vN.y)) * step(vAt.y, -1.);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15,.128,.15) * (.84 + .36 * sin(vAt.y * 2.6 + n1 * 3.) + .24 * n2), cliff);
float fallCol = smoothstep(.5, .7, vnoise(vec2(pXZ.x * .32, 3.)));
float falling = cliff * fallCol * uFall * smoothstep(.45, .8, vnoise(vec2(pXZ.x * 1.7, vAt.y * .35 + uTime * 2.2))) * (1. - under);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .8, .84), falling);
// Weed and shells at the line.
float band = 1. - smoothstep(.05, .16, abs(vAt.y - strand - .12) - .12);
float weed = band * smoothstep(.25, .55, n2) * tideMask(pXZ);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .075, .055), weed * .9);
float shell = band * step(.9, hash1(floor(pXZ * 2.7))) * (1. - smoothstep(.1, .17, length(fract(pXZ * 2.7) - .5))) * top;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .53, .5), shell * .8);
// The water the sea left standing in its floor's hollows and its runnel (land.js pondAt): its edge is the ground's.
float shoreWater = smoothstep(0., .03, vPond - vAt.y) * seaFloor * (1. - under);
float creek = 0., froth = 0.;
if (seaFloor > .01 && under < .99 && pXZ.x > -27. && pXZ.x < 29. &&
    (pXZ.y > -390. && pXZ.y < -354. || pXZ.y < -432. && pXZ.y > -443.)) {
  float bankD = 8.;
  ${channel}
  float edgeD = bankD - .98 - .44 * sin(pXZ.x * .59 + n1 * 8.) - .75 * (n2 - .5);
  float fan = 1. - smoothstep(2., 3.2, bankD);
  creek = fan * seaFloor * (1. - under);
  float brokenD = edgeD + .51 * (vnoise(pXZ * 1.65) - .5);
  shoreWater = mix(shoreWater, 1. - smoothstep(-.05,.09,brokenD),creek);
  froth = 1. - smoothstep(.018,.14,abs(brokenD));
}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .055, .07), shoreWater);
// Under the water now: dark. Sand the water left lately: dark, drying.
float drying = (1. - smoothstep(level, max(level + .05, uWetMax * tideMask(pXZ) + .1), vAt.y)) * (1. - under) * (1. - seaFloor);
diffuseColor.rgb *= mix(1., .62, max(under, drying * .9));
${BEACH_PATH}`;

/** After the light: the wet floor and its water mirror the sky and the sun; the Dawn lights its hole, in rays. */
const FLOOR_LIGHT = /* glsl */`
{
  vec3 rS = reflect(-v, vec3(0., 1., 0.));
  float fres = .03 + .97 * pow(1. - max(v.y, 0.), 5.);
  vec3 skyR = skyColor(normalize(vec3(rS.x, max(rS.y, .03), rS.z)));
  float sunR = max(dot(rS, uSun), 0.), sh = getShadowMask();
  // The sun's mirror broken by the ripples into streaks, never a white lamp lying on the sand.
  float streak = smoothstep(.45, .95, sin(dot(pXZ, vec2(.82, .57)) * 7. + n1 * 10. + n2 * 6.) * .5 + .5);
  vec3 glint = min(uSunlight * (pow(sunR, 500.) * 2.4 + pow(sunR, 90.) * .35) * streak * sh, vec3(.75, .72, .66));
  float wetFilm = seaFloor * level0 * (1. - under);
  // The wet floor shines a little, the water in it mirrors.
  outgoingLight = mix(outgoingLight, skyR * .62 + glint, shoreWater * mix(.5, .9, fres));
  outgoingLight += (skyR * .1 * fres + glint * .12) * wetFilm * (1. - shoreWater);
  if (creek > .01) {
    float run = dot(pXZ, vec2(.79,.61));
    float chop = vnoise(pXZ * vec2(1.6,.92) + .26 * uTime);
    float crest = sin(run * 8. + 8. * chop + uTime * 2.);
    float sparks = smoothstep(.64,.98,crest) * smoothstep(.39,.76,chop);
    vec3 pool = mix(vec3(.065,.125,.15), skyR * .46, .18 + .68 * fres);
    vec3 gleam = vec3(.87,.54,.26) * (.34 + .66 * sh);
    outgoingLight = mix(outgoingLight, pool + gleam * (.04 + .52 * sparks + .13 * smoothstep(.28,.89,chop) * streak), shoreWater * creek);
    outgoingLight += gleam * froth * creek * (.12 + .69 * chop);
  }
  // A thin runnel catches the light at the turn and runs down the east ramp. Seen from the ledge, the
  // entrance used to be a blind corner between two grey cliffs with just a slit of sea beyond it.
  if (uDawn.w == 0. && uTideCut.x < uTideCut.z && pXZ.x > ${LEDGE.x0}. && pXZ.x < ${TRENCH.x1}. &&
      pXZ.y > ${TRENCH.z1}. && pXZ.y < ${LEDGE.z1}. && vAt.y < ${LEDGE.y + .2}) {
    vec2 turn = pXZ - vec2(${LEDGE.x1}., ${LEDGE.z1 - 4}.);
    float across = turn.x < 0. ? turn.y : turn.y < 0. ? turn.x : length(turn);
    float along = turn.x - turn.y;
    float eddy = vnoise(vec2(along * 1.4 - uTime * 2.6, across * 4.));
    float edge = abs(across - 2. + .22 * (eddy - .5) + .12 * sin(along * 1.6));
    float flow = smoothstep(-10., .5, along) * smoothstep(.1, .5, vN.y);
    float foam = smoothstep(.76, 1., sin(2.4 * along - 4. * uTime + .45 * eddy));
    outgoingLight += vec3(.025, .38, .45) * exp(-edge * .95) * flow;
    outgoingLight += vec3(.42, .88, .9) * (1. - smoothstep(.04, .36, edge)) * (.14 + eddy * .6 + foam * 1.2) * flow;
  }
  // Water-worn joints on the Crown and the eastern cliff above the trench.
  // The lowest courses catch reflected light as the saddle crosses the sea.
  bool crown = pXZ.x >= ${CROWN.x0 - 1.1} && pXZ.x <= ${CROWN.x1 + 1.1} &&
               pXZ.y >= ${CROWN.z0 - 1.7} && pXZ.y < ${CROWN.z1}.;
  bool eastCliff = abs(pXZ.x - ${TRENCH.x1}.) < 2. && pXZ.y < ${LEDGE.z1}.;
  bool cliffEdge = abs(pXZ.x) > 149. || pXZ.y < ${BOUNDS.z0}. || (pXZ.x >= ${TRENCH.x1}. && pXZ.y < ${GUT.z0}.);
  // The grid shares normals across the toe of a cliff. Leave the flat cell to the sand.
  bool rockFace = vAt.y > ${TRENCH.y + .001} || !(crown || eastCliff);
  if ((crown || eastCliff || cliffEdge) && rockFace && vN.y < .85) {
    float side = pXZ.x + pXZ.y;
    vec2 rock = vec2(side, vAt.y);
    float chips = vnoise(rock * 3.) * .12 + vnoise(rock * .85) * .24;
    float bed = vAt.y * .39 + .28 * sin(side * .42) + .6 * n1 + chips;
    float block = side * .28 + .12 * bed + .28 * sin(floor(bed) * 4.) + .28 * chips;
    float grain = hash1(floor(vec2(block, bed)));
    vec2 edge = min(fract(vec2(block, bed)), 1. - fract(vec2(block, bed)));
    float joint = smoothstep(.003, .045, min(edge.x * 2., edge.y));
    vec3 stone = mix(vec3(.105,.124,.175), vec3(.41,.35,.32), grain * .54 + chips);
    stone *= .72 + .28 * joint + .17 * smoothstep(.86, .99, fract(bed));
    float spray = 1. - smoothstep(.1, 3., vAt.y - level + chips);
    float warm = .5 + .5 * dot(normalize(vN), uSun);
    stone *= mix(vec3(.48,.51,.68), vec3(1.14,.91,.79), warm);
    vec3 strata = mix(vec3(.155,.132,.18), stone, .45 + .22 * n1);
    float shelves = smoothstep(.53,.9, vN.y + chips * .55);
    strata = mix(strata, vec3(.19,.195,.123), shelves);
    vec3 wet = mix(vec3(.038,.093,.136), vec3(.079,.19,.2), warm);
    outgoingLight = mix(outgoingLight, mix(strata, wet, spray * .69), .81);
    outgoingLight += vec3(.075, .21, .2) * spray * smoothstep(.7,.91,vnoise(rock * vec2(.6, 2.) - uTime * .55));
    if (crown && uTrenchInset >= 0.) {
      float surf = 1. - smoothstep(.02,.33, vAt.y + 9. - chips - .18 * sin(side * 3. + uTime * 2.));
      outgoingLight += vec3(.035,.19,.21) * surf * (.1 + n2);
    }
  }
  // A burst or a turn along the walls can put the portrait boom inside
  // the east bank or the Crown. Cut just the submerged face between
  // the eye and the trench. Keep the sand and the rock over the water.
  if (uTrenchInset >= 0. && vAt.y > ${TRENCH.y + .01} && vAt.y < .3) {
    bool east = pXZ.x >= ${TRENCH.x1 - .05} && pXZ.x < cameraPosition.x &&
                pXZ.y > ${TRENCH.z0}. && pXZ.y < ${TRENCH.z1}.;
    // The last half-metre cell ramps from sand to the top of the Crown.
    bool south = pXZ.y >= ${CROWN.z0 - 1.7} && pXZ.y < cameraPosition.z &&
                 pXZ.x > ${CROWN.x0 - 1}. && pXZ.x < ${CROWN.x1 + 1}.;
    if (east || south) discard;
  }
  // A deck turn looks through the near face into the submerged north bank.
  if (uTrenchInset >= 0. && vAt.y < .3 && pXZ.y <= ${TRENCH.z0 + .01} && pXZ.y > ${TRENCH.z0 - 8}. &&
      pXZ.x > ${TRENCH.x0 - 6}. && pXZ.x < ${TRENCH.x1 + 6}.) {
    discard;
  }
  // Light thrown back by the two walls, rippling in a thin film on the trench floor.
  if (uTrenchInset >= 0. && vAt.y < ${TRENCH.y + .001} && pXZ.y < ${TRENCH.z1}. && pXZ.y > ${TRENCH.z0}. && pXZ.x > ${TRENCH.x0}. && pXZ.x < ${TRENCH.x1}.) {
    // Trace the sky's reflection only as far as the nearest standing
    // bank. A shallow look catches its foot, a steeper one its bright lip.
    vec4 box = uTideCut + vec4(uTrenchInset, 0., -uTrenchInset, 0.);
    vec2 edge = min(pXZ - box.xy, box.zw - pXZ);
    float bank = min(edge.x, pXZ.y - uTideCut.y);
    // Short runs of foam catch in the notch against the Crown.
    float toe = uTideCut.w - pXZ.y - .48;
    bank = min(bank, toe + .17 + .68 * vnoise(pXZ * .9));
    vec2 toBank = mix(box.zw, box.xy, step(vec2(0.), v.xz)) - pXZ;
    vec2 reach = abs(toBank) / max(abs(v.xz), vec2(.001));
    float path = min(reach.x, v.z > .0 ? reach.y : 1e3);
    float wash = exp(-max(bank, 0.) * .36);
    vec2 film = pXZ * vec2(3.2, 3.9) + vec2(n1 * 3., n2 * 1.8);
    float ripple = vnoise(film + vec2(n2 * 4., uTime * .8));
    float fleck = vnoise(film * 2.35 - vec2(uTime * .45, ripple * 1.7));
    float broken = (ripple - .5) * 2.1 + fleck * .63;
    float height = path * max(.01, v.y) + broken;
    float rim = exp(-abs(height - 9.) * .92);
    float shimmer = smoothstep(.4,.88, ripple * .65 + fleck * .35);
    float dusk = uSunsetBands * (.4 + .6 * smoothstep(.45,1.,sunR));
    vec3 ray = mix(vec3(.32,.89,.91),vec3(1.65,.8,.34),dusk);
    vec3 wall = mix(vec3(.016,.095,.16), vec3(.035,.52,.63), smoothstep(0.,10.,height));
    vec3 mirror = mix(wall, skyR * .75, smoothstep(7., 12., height));
    // Thin puddles settle in broad hollows. The crests between them
    // keep the sand's grain and receive shadows, even against the sun.
    float hollow = vnoise(pXZ * vec2(.23, .32) + n1 * 2.);
    float pools = smoothstep(.36, .69, hollow * .72 + n2 * .28 + (ripple - .5) * .12);
    float sheen = .08 + .23 * wash + (.17 + .24 * fres) * pools;
    vec3 sand = mix(vec3(.065,.058,.067), vec3(.16,.118,.094), n2);
    outgoingLight = mix(outgoingLight, sand * (.54 + .46 * sh), .44 * (1. - pools));
    // Only the wavelets in line with the low sun carry its gold.
    float west = dot(normalize(rS.xz + 1e-5), normalize(uSun.xz + 1e-5));
    float pathLight = smoothstep(.915, .999, west + (ripple - .5) * .024);
    float sparkle = (.04 + .96 * pools) * (.22 + .78 * sh);
    float gold = dusk * pathLight * (.14 + .52 * shimmer) * (.32 + .68 * sparkle);
    mirror = mix(mirror, vec3(.83, .35, .16), gold);
    outgoingLight = mix(outgoingLight, mirror, sheen);
    outgoingLight += ray * ((.014 + .16 * wash) * shimmer + rim * (.023 + .16 * shimmer)) * sparkle;
    outgoingLight += ray * (.14 * sparkle + gold * 1.75) * smoothstep(.77, .94, fleck);
    // Broken specular highlights thrown by the launching wall. The same clock
    // as the thorn and the foam opposite it. No outline, no attack footprint.
    float ageCross = uCrossLight.w;
    if (uCrossLight.z > 0. && ageCross >= 0. && ageCross < 5.) {
      float mid = .5 * (box.x + box.z);
      float toward = sign(mid - uCrossLight.x) * (pXZ.x - mid);
      float along = pXZ.y - uCrossLight.y;
      float pathX = toward - 2.0 - .33 * broken;
      float hot = exp(-.43 * pathX * pathX - .6 * along * along);
      float glitter = smoothstep(.51, .80, .58 * ripple + .42 * fleck);
      float crossGlint = hot * glitter * (1. - smoothstep(0., 5., ageCross));
      outgoingLight += vec3(1.18, .32, 2.35) * crossGlint * (.5 + .5 * sh);
    }
    // Keep a contact shadow under his boots when the film catches the sky.
    vec2 feet = pXZ - uCutHero.xz;
    float grounded = 1. - smoothstep(.1, 1.3, abs(uCutHero.y - 1. - vAt.y));
    outgoingLight *= 1. - grounded * .68 * exp(-dot(feet, feet) * 3.5);
    // Scalloped swash, with a ragged fringe that leaves dark sand between runs.
    if (bank < 2.) {
      float swash = vnoise(pXZ * .84 + vec2(.43, .19) * uTime);
      float front = .04 + swash * swash * 1.17 + .25 * (fleck - .5);
      float lace = 1. - smoothstep(.03, .16, abs(bank - front));
      float water = 1. - smoothstep(-.11, .07, bank - front);
      outgoingLight = mix(outgoingLight, vec3(.045,.38,.45), water * .49);
      outgoingLight += mix(vec3(.45,.78,.85), ray, .54) * (lace * (.18 + .68 * shimmer) + water * shimmer * .47);
    }
  }
  // Shallow pools break the glare on the exposed reef. A thin bright
  // edge on the seaward side separates the wet sand from standing water.
  if (seaFloor > .01 && under < .99 && level0 > .01 && uTrenchInset < 0. && vAt.y > -8.) {
    float ripple = vnoise(pXZ * vec2(.91, 1.6) + n2 * 1.7);
    float tidePool = n2 * .49 + n1 * .33 + ripple * .18;
    float water = smoothstep(.54, .61, tidePool);
    float rim = 1. - smoothstep(.006, .026, abs(tidePool - .57));
    float openAir = seaFloor * level0 * (1. - under) * (1. - shoreWater);
    vec3 reflection = mix(vec3(.07,.085,.12), skyR, .23 + .39 * fres);
    float sparkle = smoothstep(.68, .95, ripple + .18 * streak);
    outgoingLight = mix(outgoingLight, reflection, openAir * (.06 + .32 * water));
    outgoingLight += vec3(1.,.83,.56) * openAir * (.028 * rim + .31 * sparkle * (water + rim)) * (.22 + .78 * sh) * (.4 + .6 * sunR);
  }
  // Weathered timbers on the outside of the steep climb to the nest.
  if (abs(pXZ.x - ${MAST.x}.) < 3. && pXZ.y > ${MAST.z - 3}. && pXZ.y < ${MAST.z + 18}. && vAt.y > ${REEF.y + .14}) {
    float row = vAt.y * 1.52 + .1 * n2;
    float split = smoothstep(.02, .09, fract(row));
    float timber = .73 + .19 * hash1(vec2(floor(row), 7.)) + .12 * vnoise(vec2(pXZ.y, row * 9.));
    float post = 1. - smoothstep(.035,.057, abs(fract((pXZ.y - ${MAST.z}.) / 3.1) - .5));
    float brace = 1. - smoothstep(.025,.046, abs(fract((pXZ.y + vAt.y) / 4.1) - .5));
    vec3 wood = mix(vec3(.098,.058,.048), vec3(.37,.23,.14), split * timber);
    outgoingLight = mix(outgoingLight, wood * (1. - .57 * max(post, brace)) * (.57 + .43 * sh), .83);
  }
  if (uDawn.w > 0. && distance(pXZ, uDawn.xz) < 17.) {
    vec3 toD = uDawn.xyz - vAt; float dD = length(toD);
    float fallD = max(0., 1. - dD / 17.); fallD *= fallD;
    float wrapD = clamp((dot(n, toD / max(dD, .001)) + .25) / 1.25, 0., 1.);
    float angD = atan(vAt.z - uDawn.z, vAt.x - uDawn.x);
    float raysD = .45 + .55 * pow(.5 + .5 * sin(angD * 9. + vnoise(vec2(angD * 2.5, 1.)) * 5.), 3.);
    float ridge = vnoise(pXZ * 1.9 + vAt.y);
    float basin = 1. - smoothstep(6., 9., length(toD.xz));
    float vein = smoothstep(.37, .84, ridge) * basin;
    float rim = abs(length(toD.xz) - ${HOLE.r}. + (ridge - .5) * .65);
    float rockSalt = (1. - smoothstep(.03,.53,rim)) * smoothstep(.16,.8,n2 + ridge * .36);
    outgoingLight += vec3(.33,.21,.12) * rockSalt * uDawn.w * (1. - under);
    outgoingLight *= 1. - .36 * vein;
    outgoingLight += vec3(1., .7, .32) * (1. - .43 * vein) * fallD * wrapD * raysD * 1.3 * uDawn.w * (1. - under);
  }
}`;

/** A weak warm shaft standing up out of the Dawn's hole, seen from the tower at low water: one draw, additive, a
 * plane that turns to the eye (as the fires' pillars do), soft at its edges and fading upward. */
function makeShaft(shared) {
  const geometry = new THREE.PlaneGeometry(2, 1, 1, 8).translate(0, .5, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { uOn: { value: 1 }, uOut: { value: 0 }, uTime: shared?.uTime ?? { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
uniform float uOut; varying vec2 vBeam; varying float vNear;
void main() {
  vBeam = position.xy;
  vec3 foot = (modelMatrix * vec4(0., 0., 0., 1.)).xyz;
  vec2 toward = cameraPosition.xz - foot.xz;
  float away = length(toward);
  vNear = smoothstep(7., 45., away);
  vec2 across = away > .01 ? vec2(toward.y, -toward.x) / away : vec2(1., 0.);
  // While the sea lies out it is the goal: a third wider.
  float width = mix(3.6, 5.5, position.y) * (1. + .35 * uOut);
  vec3 p = foot + vec3(across.x * position.x * width, position.y * 46., across.y * position.x * width);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`
uniform float uOn, uOut, uTime; varying vec2 vBeam; varying float vNear;
void main() {
  float x = abs(vBeam.x), y = vBeam.y;
  // Flare out across the rim, then gather into the distant beacon.
  float spread = 1. + 2.8 * exp(-y * 8.);
  float core = exp(-x * x * 9. / spread), skirt = (1. - smoothstep(.05, 1., x)) * (1. - x);
  float shimmer = 1. + .12 * sin(y * 17. - uTime * .9);
  float fade = pow(1. - y, 2.2) * smoothstep(0., .12, y) * uOn;
  fade *= vNear + .19 * (1. - smoothstep(.08, .31, y)) * (1. - vNear);
  // Out of the water the low sun and the white clouds behind it washed it out (the driver): stronger and warmer then.
  vec3 hot = mix(vec3(.62, .42, .17), vec3(1., .6, .2), uOut), warm = mix(vec3(.26, .16, .06), vec3(.42, .22, .06), uOut);
  float shafts = pow(.5 + .5 * sin(atan(vBeam.x * .16, y + .04) * 30. + .2 * uTime), 4.);
  float rays = (1. - smoothstep(.1, .42, y)) * (1. - smoothstep(.48, 1., x));
  gl_FragColor = vec4((hot * core + warm * skirt + hot * shafts * rays * .63) * shimmer * fade * (1. + .9 * uOut), 1.);
}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(HOLE.x, HOLE.y, HOLE.z);
  mesh.name = 'shore-shaft';
  // The vertex shader expands the unit plane to a 46 m column facing the eye.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 23, 0), 25);
  mesh.renderOrder = 7;
  // Its foot aglow on the hole's floor while the sea lies out: a warm round of light under the shaft (one draw more).
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uOn: material.uniforms.uOn, uOut: material.uniforms.uOut },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`varying vec2 vAt; void main() { vAt = position.xz * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */`
uniform float uOn, uOut; varying vec2 vAt;
void main() {
  float r = length(vAt), a = (1. - smoothstep(.15, 1., r)) * uOn * uOut;
  gl_FragColor = vec4(vec3(.9, .52, .16) * a * a * .8, 1.);
}`
  }));
  glow.scale.set(HOLE.inner * 2.6, 1, HOLE.inner * 2.6);
  glow.name = 'shore-shaft-foot';
  glow.renderOrder = 7;
  mesh.add(glow);
  // The shaft lights the sand below the slab, never the coplanar top of it.
  glow.position.set(0, .025, 0);
  return { mesh, glow, on: material.uniforms.uOn, out: material.uniforms.uOut };
}

/** A thin beam of one tint from a to b (a rope, a stringer), `w` thick. */
function beam(a, b, w, colour) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  const g = new THREE.BoxGeometry(w, w, len).toNonIndexed();
  g.applyMatrix4(new THREE.Matrix4().lookAt(new THREE.Vector3(), d, Math.abs(d.y) > .999 * len ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2));
  const n = g.attributes.position.count, t = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) t.set(colour, i * 3);
  g.deleteAttribute('uv');
  g.setAttribute('_tint', new THREE.BufferAttribute(t, 3));
  return g;
}

/** A list of triangles (each three [x, y, z]) as one flat-shaded tinted geometry. */
function facets(tris, colours) {
  const pos = new Float32Array(tris.length * 9), tint = new Float32Array(tris.length * 9);
  tris.forEach((t, i) => t.forEach((v, k) => { pos.set(v, i * 9 + k * 3); tint.set(colours[i], i * 9 + k * 3); }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('_tint', new THREE.BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * The floater as a SHIP, in its own frame (its walk's top at 0, its length along z, her bow north at -z): the third
 * blind player crossed her as "a jetty", and the riddle hangs on her being a ship that swims. From 60 m: a rounded hull
 * of strakes whose keel sweeps up to bow and stern, a planked bulwark whose sheer rises to both ends (it also says
 * "not here" from the side), a broken mast leaning out over her side with a rag of sail, the lantern on its post at
 * the bow, her name on the bow. Her walk is as the rules have it: planks the full beam, end to end.
 */
const SHIP = { keel: -3.3, ends: -1.1, sheer: .85, rise: { bow: 1.5, stern: 1.05 }, mast: { x: 1.15, z: -3.5 } };
function bridgeGeometry() {
  const L = FLOATER.long / 2, W = FLOATER.beam / 2, parts = [];
  // The hull: sections along her length, each from the deck's edge round the bilge to the keel; the keel sweeps up to
  // both ends (more sharply at the bow), and below the deck the sections draw in toward the ends: a ship, not a box.
  // At the deck's edge she keeps the full beam, where her walk and bulwark stand.
  const stations = 14, segs = 5, tris = [], colours = [];
  const depth = z => { const e = Math.abs(z) / L, k = z < 0 ? 1.25 : 1; return SHIP.keel + (SHIP.ends - SHIP.keel) * Math.pow(e, 2.4 * k); };
  const half = (z, u) => { const e = Math.abs(z) / L; return W * (1 - .5 * Math.pow(e, 3) * Math.min(1, u * 2.5)) * Math.cos(u * Math.PI / 2) ** .7; };
  const at = (i, j, side) => {
    const z = -L + 2 * L * i / stations, u = j / segs, d = depth(z);
    return [side * half(z, u), -.42 + (d + .42) * Math.sin(u * Math.PI / 2), z];
  };
  for (const side of [-1, 1]) for (let i = 0; i < stations; i++) for (let j = 0; j < segs; j++) {
    const a = at(i, j, side), b = at(i + 1, j, side), c = at(i, j + 1, side), d = at(i + 1, j + 1, side);
    const shade = TINT.hull.map(v => v * (j % 2 ? .82 : 1.08));
    if (side > 0) tris.push([a, c, b], [b, c, d]); else tris.push([a, b, c], [b, d, c]);
    colours.push(shade, shade);
  }
  // Bow and stern closed: each end a fan from the deck's edges down to the keel.
  for (const [i, sign] of [[0, -1], [stations, 1]]) for (let j = 0; j < segs; j++) {
    const a = at(i, j, -1), b = at(i, j + 1, -1), c = at(i, j, 1), d = at(i, j + 1, 1);
    if (sign < 0) tris.push([a, c, b], [b, c, d]); else tris.push([a, b, c], [b, d, c]);
    colours.push(TINT.hull, TINT.hull);
  }
  parts.push(facets(tris, colours));
  // Her walk, as before: planks the full beam with their seams, cross battens under the edge.
  const planks = 7, pw = (2 * W) / planks;
  for (let i = 0; i < planks; i++) {
    const x0 = -W + i * pw + .025, shade = .92 + .12 * ((i * 37) % 5) / 4;
    parts.push(block(x0, x0 + pw - .05, -.42, 0, -L + (i % 2) * .3, L - ((i + 1) % 2) * .3, TINT.floater.map(c => c * shade)));
  }
  for (let z = -L + 1; z <= L - 1; z += 2) parts.push(block(-W - .06, W + .06, -.62, -.42, z - .12, z + .12, TINT.deck));
  // The bulwark: her topside, a closed planked wall where the rules' rail stands (a fence of boards read as a jetty), in
  // the hull's dark with one pale strake, its top rising high to the bow and less to the stern (the sheer), a cap rail
  // over it; the stanchions only inside, where he walks.
  const n = 13;
  for (const side of [-1, 1]) {
    const x = side * (W - .12);
    for (let i = 0; i < n; i++) {
      const z0 = -L + 2 * L * i / n, z1 = -L + 2 * L * (i + 1) / n, mid = (z0 + z1) / 2, e = Math.abs(mid) / L;
      const top = SHIP.sheer + (mid < 0 ? SHIP.rise.bow : SHIP.rise.stern) * Math.pow(e, 3);
      parts.push(block(x - .07, x + .07, -.42, top - .1, z0, z1 + .01, TINT.hull.map(v => v * 1.2)));
      parts.push(block(x - .08, x + .08, top * .45, top * .45 + .12, z0, z1 + .01, TINT.deck.map(v => v * 1.15)));
      parts.push(block(x - .12, x + .12, top - .1, top, z0, z1 + .01, TINT.deck));
      parts.push(block(x - side * .16 - .06, x - side * .16 + .06, -.1, top - .1, z0 - .06, z0 + .06, TINT.deck));
    }
  }
  // The mast: broken, its foot against the bulwark, leaning out over her side and aft; a yard hangs from it, a rag of
  // sail from the yard, torn.
  const m = SHIP.mast, foot = [m.x, 0, m.z], top = [m.x + 2.6, 6.4, m.z + 1.4];
  parts.push(beam(foot, top, .32, TINT.deck.map(v => v * .8)));
  const yardMid = [m.x + 2.1, 5.2, m.z + 1.1];
  parts.push(beam([yardMid[0] - .4, yardMid[1] + .3, yardMid[2] - 2.4], [yardMid[0] + .4, yardMid[1] - .3, yardMid[2] + 2.4], .14, TINT.deck));
  const sail = TINT.rope.map(v => v * 1.15), rag = [];
  const yz = t => [yardMid[0] - .4 + .8 * t, yardMid[1] + .3 - .6 * t, yardMid[2] - 2.4 + 4.8 * t];
  for (const [t0, t1, drop] of [[0, .3, 2.6], [.3, .55, 1.4], [.6, .95, 2.1]]) {
    const a = yz(t0), b = yz(t1), lowA = [a[0] + .35, a[1] - drop, a[2] + .1], lowB = [b[0] + .25, b[1] - drop * .7, b[2] - .1];
    rag.push([a, b, lowA], [b, lowB, lowA], [a, lowA, b], [b, lowA, lowB]);
  }
  parts.push(facets(rag, rag.map(() => sail)));
  // The bow's tall post, its arm and the lantern's frame (its flame is its own: LANTERN).
  parts.push(block(.9, 1.12, -.1, 3.1, -L + .3, -L + .52, TINT.deck), block(.05, 1.12, 2.92, 3.08, -L + .33, -L + .49, TINT.deck));
  parts.push(block(.12, .48, 2.22, 2.3, -L + .23, -L + .59, TINT.iron), block(.12, .48, 2.72, 2.82, -L + .23, -L + .59, TINT.iron));
  for (const [dx, dz] of [[.12, .23], [.44, .23], [.12, .55], [.44, .55]]) parts.push(block(dx, dx + .04, 2.3, 2.72, -L + dz, -L + dz + .04, TINT.iron));
  return mergeGeometries(parts);
}
/** Her name on both sides of the bow, painted pale on a dark board (one small texture, one draw). */
function nameBoards() {
  if (typeof document === 'undefined') return new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 48;
  const c = canvas.getContext('2d');
  c.fillStyle = '#2b2622'; c.fillRect(0, 0, 256, 48);
  c.fillStyle = '#d8cfbd'; c.font = 'bold 30px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('PATIENCE', 128, 26);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const L = FLOATER.long / 2, W = FLOATER.beam / 2, boards = [];
  for (const side of [-1, 1]) {
    const g = new THREE.PlaneGeometry(1.9, .36);
    g.rotateY(side * Math.PI / 2);
    g.translate(side * (W + .02), SHIP.sheer * .3, -L + 2.4);
    boards.push(g);
  }
  // The lee board gets no direct sun. Keep the pale paint readable there
  // with a fill from the same map, leaving the dark wood dark.
  const mesh = new THREE.Mesh(mergeGeometries(boards), new THREE.MeshLambertMaterial({
    map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: .52
  }));
  mesh.name = 'shore-ship-name';
  return mesh;
}
// Outside the shore the rules catch up on entry (script.enter). Show that same
// water now. Either the lamp or the hull may be the first call of a frame.
const away = new WeakMap();
export function shorePicture(run) {
  const s = notesOf(run), t = s?.tide;
  if (!t || run.part === 'shore') {
    away.delete(run);
    return s;
  }
  const elapsed = t.seen == null ? 0 : Math.min(Math.max(0, run.tick - t.seen), 200 * SECOND);
  let c = away.get(run);
  const start = c?.start;
  if (!c || c.story !== s || c.source !== t || c.seen !== t.seen || c.tick > run.tick ||
      start.phase !== t.phase || start.t !== t.t || start.from !== (t.from ?? 0) ||
      start.rung !== t.rung || start.free !== t.free || start.queue.length !== t.queue.length ||
      start.queue.some((bell, i) => bell !== t.queue[i])) {
    c = { story: s, source: t, seen: t.seen, start: keepTide(t), elapsed: 0, tide: { ...t, queue: [...t.queue] } };
    away.set(run, c);
  }
  if (elapsed > c.elapsed) stepTide(c.tide, [], elapsed - c.elapsed);
  c.elapsed = elapsed;
  c.tick = run.tick;
  // Only the water moves while away. Keep the real crossing progress, but
  // discard the deck height recorded when the player left.
  const f = s.floater;
  if (!f) return { ...s, tide: c.tide };
  if (!c.pose || c.poseAt !== elapsed || c.share !== f.share || c.floated !== f.floated) {
    c.pose = floaterPose({ tide: c.tide, floater: f });
    c.poseAt = elapsed;
    c.share = f.share;
    c.floated = f.floated;
  }
  return { ...s, tide: c.tide, floater: { ...f, pose: c.pose } };
}

/** Where the lantern's flame hangs in the floater's frame. */
const LANTERN = [.3, 2.5, -FLOATER.long / 2 + .41];

// The shore may not have ticked yet, in particular on Continue. Use the deck the
// rules would supply, then rock only the hull and its lamp, never the ramps.
function placeHull({ position, rotation }, s, tick = 0) {
  if (!s?.tide || !s.floater) return null;
  const { floated, share } = s.floater, pose = s.floater.pose ?? floaterPose(s);
  position.set(pose.x, pose.y, pose.z);
  rotation.set(0, -pose.yaw - Math.PI / 2, 0);
  const afloat = pose.y > FLOATER_AT.bar.top + .05;
  if (!floated && (afloat || levels(s.tide).ahead > -1.5)) {
    const t = tick / 60, k = afloat ? 1 : .45;
    rotation.z = Math.sin(t * .9) * .035 * k;
    rotation.x = Math.sin(t * .6 + 1) * .012 * k;
    position.y += Math.sin(t * .7) * .05 * k;
  }
  // It bumps against the stump as it comes in, and settles.
  if (!floated && share > .9) rotation.z += Math.sin((share - .9) * 60) * .04 * (1 - share) * 10;
  return pose;
}

/** The ramp in its own frame: 1 m long along z (scaled to its slope's length), its top at 0; its high end at -z. */
function rampGeometry() {
  const W = FLOATER.beam / 2, parts = [], n = 12;
  parts.push(block(-W, -W + .2, -.45, 0, -.5, .5, TINT.hull), block(W - .2, W, -.45, 0, -.5, .5, TINT.hull));
  for (let i = 0; i < n; i++) {
    const z0 = -.5 + i / n + .008, shade = .9 + .14 * ((i * 53) % 7) / 6;
    parts.push(block(-W + .12, W - .12, -.22, 0, z0, z0 + 1 / n - .016, TINT.floater.map(c => c * shade)));
  }
  // Posts and a rope each side, as the rules' rails (index.js floaterSolids); thin along z, for the frame is stretched.
  for (const side of [-1, 1]) {
    const x = side * (W - .12);
    for (const z of [-.48, -.16, .16]) parts.push(block(x - .06, x + .06, 0, .8, z - .008, z + .008, TINT.deck));
    parts.push(block(x - .025, x + .025, .72, .77, -.5, .3, TINT.rope));
  }
  return mergeGeometries(parts);
}

/**
 * The Dawn on its stone at the bottom of its hole: a small sun with a body, the same sign as on his chest (a disc and
 * eight rays, kit.js), slowly turning and breathing over a carved slab, a white-gold heart in it and a soft halo
 * round it that turns to the eye. Gold over its own light; it may be warm in the ash, for it is the goal.
 */
function makeDawn(shared) {
  const group = new THREE.Group();
  group.name = 'shore-dawn';
  const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.35, .48) });
  const parts = [new THREE.CylinderGeometry(.32, .32, .07, 28).rotateX(Math.PI / 2)];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, long = i % 2 ? .2 : .3;
    parts.push(new THREE.BoxGeometry(.07, long, .05).translate(0, .38 + long / 2, 0).rotateZ(-a));
  }
  for (const g of parts) g.deleteAttribute('uv');
  const body = new THREE.Mesh(mergeGeometries(parts.map(g => g.toNonIndexed())), gold);
  const heart = new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.3, 2) }));
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: { uTime: shared?.uTime ?? { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv * 2. - 1.;
  vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.);
  mv.xy += position.xy * 1.9;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */`
uniform float uTime; varying vec2 vUv;
void main() {
  float r = length(vUv), a = atan(vUv.y, vUv.x);
  float glow = exp(-r * r * 9.) * .55 + exp(-r * 3.2) * .12;
  float rays = pow(.5 + .5 * sin(a * 8. + uTime * .2), 6.) * exp(-r * 2.4) * .25;
  gl_FragColor = vec4(vec3(1., .74, .36) * (glow + rays) * (1. - smoothstep(.8, 1., r)), 1.);
}`
  }));
  halo.frustumCulled = false;
  halo.renderOrder = 7;
  const turning = new THREE.Group();
  turning.add(body, heart, halo);
  turning.position.y = 1.1;
  group.add(turning);
  // Its stone: a low carved slab on the hole's floor, two rings of it.
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, .08, 32).translate(0, .04, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(.16, .13, .1) }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(.75, .86, 32).rotateX(-Math.PI / 2).translate(0, .085, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(.9, .6, .25) }));
  group.add(slab, ring);
  group.position.set(HOLE.x, HOLE.y, HOLE.z);
  return {
    group,
    update(tick) {
      const t = tick / 60;
      body.rotation.y = t * .5;
      turning.position.y = 1.1 + Math.sin(t * 1.3) * .08;
      const beat = 1 + Math.sin(t * 2.1) * .06;
      heart.scale.setScalar(beat);
    }
  };
}

/**
 * The two bells, bronze under the ash, a bell's own profile (lip, waist, shoulder, crown and its loop) turned round,
 * each its size; each hangs from the beam on its yoke and swings when struck (a dull short nod when nothing can be
 * done now). A ring runs out over the water from the tower. (No plates: unreadable signs were worse than none.)
 */
/** The tower's posts and the beam the bells hang from (their own mesh: cut round the line to the hero, CUT). */
function frameGeometry() {
  // A gallows: one post at the deck's east end, the beam reaching west over both bells, a brace under it; no post on
  // the west, where the line from the deck to the ship and the hole runs.
  const bz = BELLS.low.z, x0 = BELLS.high.x - .7, x1 = Math.min(TOWER.x + 4.2, BELLS.low.x + 1.1), top = TOWER.deck + 3.6;
  const trim = [];
  // Lapped iron bands over the end grain and hemp around each hanger.
  for (const x of [x0 + .14, x1, x1 - 1.86]) {
    trim.push(block(x - .082, x + .082, top - .024, top + .433, bz - .248, bz + .248, TINT.iron));
    for (const z of [bz - .25, bz + .25]) trim.push(block(x - .036, x + .036, top + .16, top + .24, z - .02, z + .02, BRONZE));
  }
  for (const b of Object.values(BELLS)) for (const sign of [-1, 1]) {
    const x = b.x + sign * b.r * .24;
    for (let i = -1; i <= 1; i++) {
      const at = x + i * .06;
      trim.push(block(at - .025, at + .025, top - .036, top + .442, bz - .254, bz + .254, [.43,.32,.19]));
    }
  }
  for (const y of [TOWER.deck + .17, top - .22]) trim.push(block(x1 - .34, x1 + .34, y - .095, y + .095, bz - .34, bz + .34, TINT.iron));
  return mergeGeometries([...trim,
    block(x1 - .3, x1 + .3, TOWER.deck, TOWER.deck + 4, bz - .3, bz + .3, TINT.deck),
    block(x0, x1 + .3, top, top + .4, bz - .22, bz + .22, TINT.deck),
    beam([x1 - .2, TOWER.deck + 2.2, bz], [x1 - 1.9, top, bz], .22, TINT.deck)]);
}
/**
 * The bell frame and the bells are cut where they stand between the eye and him (a dither round the line from the eye
 * to his chest, as the forest's rims are): on the deck the eye stands over his shoulder and the beam was hiding him
 * for seconds (the eye's wander). Cut so, they never hide him, and the depth test leaves them out (alphaTest).
 */
const cutHero = { value: new THREE.Vector3(0, -1e4, 0) };
const CUT = /* glsl */`
float top = smoothstep(.55, .9, vN.y);
diffuseColor.rgb = vTint * mix(.86, 1.04, top);
{
  vec3 toH = uCutHero - cameraPosition; float lenH = length(toH); vec3 dirH = toH / max(lenH, 1e-4);
  float alongH = dot(vAt - cameraPosition, dirH), offH = length(vAt - cameraPosition - dirH * alongH);
  if (alongH > 0. && alongH < lenH - .4 && hash1(floor(gl_FragCoord.xy)) < 1. - smoothstep(.7, 1.3, offH)) discard;
}`;
// The bells themselves are never cut (the third blind player: the bell he had just struck dissolved before his eyes
// as the eye turned, and he took it for broken); the frame alone gives way.
const PLAIN = CUT.slice(0, CUT.indexOf('{\n  vec3 toH'));
const cutMaterial = (tinted, key, extra = {}, cut = true) => {
  const m = tinted(key, { head: 'varying vec3 vTint; varying vec3 vN; uniform vec3 uCutHero;\n', uniforms: { uCutHero: cutHero }, albedo: cut ? CUT : PLAIN, ...extra });
  m.alphaTest = .01;
  return m;
};

/** The beam the bells hang from, and their bronze: it keeps its warmth in the ash (the deck is about them). */
/** Bared, the eye looks down this much more steeply, over the gallows' beam onto the ship (test/shore-vista.test.js). */
const VISTA_UP = 7;
const BEAM_Y = TOWER.deck + 3.6, BRONZE = [.46, .31, .13];
/** The gallows and its bells as boxes (x, y, z spans), for the tests of what it may hide (test/shore-vista.test.js). */
export const GALLOWS = (() => {
  const bz = BELLS.low.z, x0 = BELLS.high.x - .7, x1 = Math.min(TOWER.x + 4.2, BELLS.low.x + 1.1);
  const out = {
    post: { x: [x1 - .3, x1 + .3], y: [TOWER.deck, TOWER.deck + 4], z: [bz - .3, bz + .3] },
    beam: { x: [x0, x1 + .3], y: [BEAM_Y, BEAM_Y + .4], z: [bz - .22, bz + .22] },
    brace: { x: [x1 - 2.1, x1], y: [TOWER.deck + 2.1, BEAM_Y], z: [bz - .15, bz + .15] }
  };
  for (const [name, b] of Object.entries(BELLS)) out[`${name} bell`] = { x: [b.x - b.r, b.x + b.r], y: [b.low, BEAM_Y], z: [b.z - b.r, b.z + b.r] };
  return out;
})();
// The lip is rolled inwards. The shaded inner bell and the relief on the
// outside move on the same pivot, including when the bell only nods.
// A rising swell over a still waterline. Cast it into the flood bell
// and paint it large on both sides of the ship. These are local coordinates
// so the two strokes stay put when the bell swings and the ship rolls.
const SWELL = /* glsl */`
float swellMark(vec2 p) {
  float x = abs(p.x);
  float rise = .53 - .76 * smoothstep(.04,.72,x);
  float ink = min(abs(p.y - rise), abs(p.y + .73));
  return (1. - smoothstep(.078,.232,ink)) * (1. - smoothstep(.83,.98,x));
}
`;
const HULL_MARK = /* glsl */`
if (abs(vHull.x) > ${FLOATER.beam / 2 - .065} && abs(vHull.z - 2.6) < 2. && vHull.y < .86 && vHull.y > -.42) {
  vec2 p = vec2((vHull.z - 2.6) / 1.98, (vHull.y - .31) / .72);
  outgoingLight = mix(outgoingLight, vec3(1.48,.76,.13), swellMark(p));
}`;

const CAST = /* glsl */`
if (vTint.r > .4) {
  float band = vBell.y + 1.;
  float heading = atan(vBell.x, vBell.z + .00001);
  float angle = heading * 6.;
  float crown = .374 + .056 * sin(angle) + .017 * sin(2. * angle - 1.);
  float seam = abs(band - crown);
  float wave = 1. - smoothstep(.013,.023, seam);
  vec2 alloyAt = vec2(vBell.x - vBell.z, vBell.y);
  float pits = vnoise(alloyAt * 63.);
  float patina = .54 * vnoise(alloyAt * 14.) + .46 * pits;
  vec3 bronze = mix(vec3(.077,.155,.117), vTint * vec3(1.,.85,.68), smoothstep(.16,.47,patina));
  bronze *= .79 + .38 * pits;
  bronze *= 1. - .63 * (1. - smoothstep(.02,.038,seam));
  if (uFlood) {
    float turn = fract((heading - .25) * .477465 + .5) * 2. - 1.;
    float mark = swellMark(vec2(turn, (band - .571) / .317));
    diffuseColor.rgb = mix(bronze * .45, vec3(.054,.039,.023), smoothstep(.18,.24,band) * (1. - smoothstep(.85,.91,band)));
    glow += vec3(1.48,.76,.13) * mark;
  } else {
    diffuseColor.rgb = mix(bronze, vec3(.91,.56,.175), max(wave,step(.69,vTint.r)));
  }
}`;
const POLISH = /* glsl */`
if (vTint.r > .4) {
  vec3 castN = normalize(vN);
  float sheen = .55 * pow(max(0.,dot(reflect(-v,castN),uSun)), 18.);
  float edge = pow(1. - clamp(dot(v,castN),0.,1.),3.);
  outgoingLight += vec3(1.,.57,.21) * (sheen + .17 * edge + .075 * step(.69,vTint.r));
}`;
const WOOD = /* glsl */`
if (abs(vTint.r - .3) < .001) {
  vec2 plank = vAt.x > ${BELLS.low.x + .79} && vAt.y < ${BEAM_Y} ? vec2(vAt.y,vAt.x + vAt.z) : vec2(vAt.x,vAt.y + vAt.z);
  float knot = vnoise(plank * vec2(1.3,6.));
  float grain = vnoise(plank * vec2(1.6,39.) + 2.5 * knot);
  diffuseColor.rgb = mix(vec3(.12,.051,.031),vec3(.49,.29,.16), grain * .78 + knot * .31);
}`;

const BELL_PROFILE = [[0, 1.08], [.18, 1.08], [.24, 1.02], [.3, .96], [.42, .9], [.5, .78], [.52, .55], [.56, .32], [.66, .14],
  [.8, .04], [.86, 0], [.8, .01]];
function makeBells(tinted) {
  const out = {};
  for (const [name, b] of Object.entries(BELLS)) {
    const tall = b.high - b.low, r = b.r;
    const shell = new THREE.LatheGeometry(BELL_PROFILE.slice().reverse().map(([x, y]) => new THREE.Vector2(x * r * 1.15, y * tall - tall)), 24).toNonIndexed();
    const loop = new THREE.TorusGeometry(r * .18, r * .05, 6, 12).translate(0, .08, 0).toNonIndexed();
    const clapper = new THREE.SphereGeometry(r * .16, 10, 6).translate(0, -tall * 1.025, 0).toNonIndexed();
    const tint = (g, c) => { const n = g.attributes.position.count, t = new Float32Array(n * 3); for (let i = 0; i < n; i++) t.set(c, i * 3); g.deleteAttribute('uv'); g.setAttribute('_tint', new THREE.BufferAttribute(t, 3)); return g; };
    // It HANGS: a yoke of two straps from the beam down to its crown, air under it; it swings from the beam.
    const drop = BEAM_Y - (b.high + .1);
    const straps = [-1, 1].map(side => tint(new THREE.BoxGeometry(.06, drop, .06).translate(side * r * .22, drop / 2 + .05, 0).toNonIndexed(), TINT.iron));
    const yoke = tint(new THREE.BoxGeometry(r * .7, .12, .16).translate(0, drop, 0).toNonIndexed(), TINT.deck);
    // High and low tide each leave a pair of bronze lines. Let a broken
    // green patina lie in the hollows, away from the polished edges.
    const flood = name === 'high';
    const rings = [[.416, .9], [.522, .54], [.592, .26], [.75, .085], [.81, .035]];
    const bands = rings.flatMap(([radius, up], i) => {
      if (flood && i === 1) return []; // Leave the face free for the gilt wave.
      const profile = [[.01,-.014],[.039,-.009],[.038,.014],[-.018,.025]];
      const g = new THREE.LatheGeometry(profile.map(([dr, dy]) => new THREE.Vector2((radius + dr) * r * 1.15, (up + dy - 1) * tall)), 24).toNonIndexed();
      return tint(g, i === 1 || i === 3 ? [.105,.115,.09] : [.76,.47,.16]);
    });
    const lining = new THREE.LatheGeometry([[0,.93],[.4,.78],[.46,.36],[.63,.1],[.81,.006]].map(([x,y]) =>
      new THREE.Vector2(x * r * 1.15, (y - 1) * tall)), 24).toNonIndexed();
    const mesh = new THREE.Mesh(mergeGeometries([...bands, tint(lining, [.098,.054,.027]), tint(shell, BRONZE), tint(loop, TINT.iron), tint(clapper, TINT.iron), ...straps, yoke]),
      cutMaterial(tinted, 'shore-bell', {
        head: 'varying vec3 vTint, vN, vBell; uniform bool uFlood;\n' + SWELL,
        vertexHead: 'attribute vec3 _tint; uniform float uBellHeight;\n',
        vertex: 'vTint = _tint; vN = normalize(mat3(modelMatrix) * objectNormal); vBell = position / uBellHeight;',
        uniforms: { uBellHeight: { value: tall }, uFlood: { value: flood } },
        ash: false, albedo: PLAIN + CAST, after: POLISH
      }, false));
    mesh.castShadow = true;
    mesh.name = `shore-bell-${name}`;
    mesh.position.y = -drop;
    const pivot = new THREE.Group();
    pivot.position.set(b.x, BEAM_Y, b.z);
    pivot.add(mesh);
    out[name] = { pivot, angle: 0, speed: 0 };
  }
  return out;
}
/** A ring over the water from the tower, struck: white, widening and fading (one mesh, the last bell's). */
function makeRing() {
  const mesh = new THREE.Mesh(new THREE.RingGeometry(.92, 1, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uFade: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float uFade; void main() { gl_FragColor = vec4(vec3(.85, .9, .95) * uFade * .6, 1.); }'
  }));
  mesh.name = 'shore-bell-ring';
  mesh.visible = false;
  mesh.frustumCulled = false;
  return { mesh, age: 1e9 };
}

/** The white line far out while the sea lies out: thin at first, growing to the wall (from the first moment). */
function makeHorizon(shared) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(BOUNDS.x1 - BOUNDS.x0 + 120, 1, 64, 1).translate(0, .5, 0), new THREE.ShaderMaterial({
    uniforms: { uTime: shared?.uTime ?? { value: 0 }, uGrow: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
uniform float uTime, uGrow; varying vec2 vUv;
float h(float x) { return fract(sin(x * 127.1) * 43758.5); }
void main() {
  float rag = .7 + .3 * sin(vUv.x * 90. + uTime * .7) * sin(vUv.x * 37. - uTime * .4);
  float a = (1. - smoothstep(rag * .8, rag, vUv.y)) * (.55 + .45 * uGrow);
  gl_FragColor = vec4(vec3(.93, .95, .97), a);
}`
  }));
  mesh.name = 'shore-horizon';
  mesh.position.set((BOUNDS.x0 + BOUNDS.x1) / 2, 0, -506);
  mesh.visible = false;
  return mesh;
}

/** The floater's mooring on its bar: a post and a slack rope to its side, laid again only when the ship has moved. */
const MOOR = { x: FLOATER_AT.bar.x + FLOATER.beam / 2 + 3.2, z: FLOATER_AT.bar.z + 9 };
// The hull is the broken ship from the cast. A continuous walk over its ribs and the two
// ramps share the board dimensions. Scale about the seabed as they heave out of the sand.
function narrowWrecks(file, toon, tinted) {
  const group = new THREE.Group(), boards = [];
  group.position.y = TRENCH.y;
  group.name = 'shore-narrow-wrecks';
  const hull = file.scene.getObjectByName('ShipBroken').clone();
  hull.position.set(0, 0, 0);
  hull.scale.setScalar(1);
  const box = new THREE.Box3().setFromObject(hull), size = box.getSize(new THREE.Vector3());
  hull.traverse(o => {
    if (!o.isMesh) return;
    o.material = toon({ key: 'shore-broken-hull', map: o.material.map, color: o.material.map ? 0xffffff : o.material.color });
    o.castShadow = o.receiveShadow = true;
  });
  for (const { x, z, hw, hl, rw, ramp, dir } of WRECKS) {
    const ship = hull.clone();
    ship.scale.set(2 * hw / size.x, 2.3 / size.y, 2 * hl / size.z);
    ship.rotation.y = dir < 0 ? Math.PI : 0;
    ship.position.set(x, 1.92 - box.max.y * ship.scale.y, z);
    group.add(ship);
    const edge = z - dir * hl;
    boards.push(block(x - hw, x + hw, 1.7, 1.89, z - hl, z + hl, TINT.hull));
    for (let k = 0; k < 14; k++) {
      const start = z - hl + k * hl / 7;
      boards.push(block(x - hw, x + hw, 1.88, 2, start, start + hl / 7 - .018, k % 3 ? TINT.floater : TINT.deck));
    }
    for (const side of [-1, 1]) {
      const rib = x + side * (hw - .16);
      boards.push(block(rib - .08, rib + .08, 2, 2.16, z - hl, z + hl, TINT.hull));
    }
    const pitch = -dir * Math.atan(2 / ramp), length = Math.hypot(ramp, 2);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12 - .5) * length, b = a + length / 12;
      boards.push(block(-rw + .06 * Math.sin(k * 2), rw + .05 * Math.cos(k), -.17, 0, a, b - .015,
        k % 2 ? TINT.deck : TINT.floater).rotateX(pitch).translate(x, 1, edge - dir * ramp / 2));
    }
    for (const side of [-1, 1]) boards.push(block(side * (rw - .2) - .09, side * (rw - .2) + .09, -.26, .045,
      -length / 2, length / 2, TINT.rope).rotateX(pitch).translate(x, 1, edge - dir * ramp / 2));
  }
  const walk = new THREE.Mesh(mergeGeometries(boards), tinted('shore-floater'));
  walk.castShadow = walk.receiveShadow = true;
  group.add(walk);
  return group;
}

/**
 * A pennant on a tall pole beside the foot of her stern ramp where she lies across the gut: the way aboard, seen from
 * the deck and from beside her hull (the third blind player spent 1.5 minutes against her side looking for it). Pale,
 * never red (the cloak's) nor gold (the fire's); it stirs in the wind.
 */
function makePennant(tinted) {
  const x = FLOATER_AT.gut.x + FLOATER.beam / 2 + .9, z = FLOATER_AT.gut.z + FLOATER.long / 2 + RAMP_RUN - .6;
  const y = land(x, z) ?? -.5, group = new THREE.Group();
  group.position.set(x, y, z);
  const pole = new THREE.Mesh(mergeGeometries([beam([0, 0, 0], [0, 5.2, 0], .12, TINT.deck), block(-.2, .2, 0, .25, -.2, .2, TINT.hull)]), tinted('shore-floater'));
  pole.name = 'shore-pennant-pole';
  const flag = new THREE.Mesh(facets([[[0, 0, 0], [0, -.7, 0], [1.8, -.35, 0]], [[0, 0, 0], [1.8, -.35, 0], [0, -.7, 0]]], [[.78, .76, .7], [.78, .76, .7]]), tinted('shore-floater'));
  flag.position.y = 5.1;
  flag.name = 'shore-pennant';
  group.add(pole, flag);
  return { group, flag };
}
function makeMooring(tinted) {
  const group = new THREE.Group(), material = tinted('shore-floater');
  const foot = land(MOOR.x, MOOR.z) ?? -.5;
  const post = new THREE.Mesh(block(MOOR.x - .14, MOOR.x + .14, foot - .4, foot + 1.6, MOOR.z - .14, MOOR.z + .14, TINT.deck), material);
  const rope = new THREE.Mesh(new THREE.BufferGeometry(), material);
  post.name = rope.name = 'shore-mooring';
  group.add(post, rope);
  let laid = null;
  return {
    group,
    get visible() { return group.visible; }, set visible(v) { group.visible = v; },
    lay(at) {
      const end = new THREE.Vector3(at.x + FLOATER.beam / 2, at.y - .2, MOOR.z - 2);
      if (laid && laid.distanceTo(end) < .02) return;
      laid = end.clone();
      const top = new THREE.Vector3(MOOR.x, foot + 1.5, MOOR.z), mid = top.clone().lerp(end, .5);
      mid.y = Math.min(top.y, end.y) - .7;
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([top, mid, end]), 10, .04, 4).toNonIndexed();
      const n = g.attributes.position.count, t = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) t.set(TINT.rope, i * 3);
      g.deleteAttribute('uv');
      g.setAttribute('_tint', new THREE.BufferAttribute(t, 3));
      rope.geometry.dispose();
      rope.geometry = g;
    }
  };
}

const WRECK_NAMES = new Set(['kettle', 'gull', 'barrow']);
let built = null;
const once = () => built ??= { land: landGeometry(), things: thingsGeometry(), distant: landGeometry(true) };

// At low eye level the forest bank screens the beach. Keep the full coast
// on the open road and above the trees while the sea is moving.
export function distantBank(run, camera, phase, wasFar) {
  const distance = run.hero.z - BOUNDS.z1;
  if (phase === 'middle') return distance > (wasFar ? 112 : 124);
  return !!phase && run.part === 'forest' && !run.hero.cloak &&
    camera?.position.y < (wasFar ? 30 : 27) && distance > (wasFar ? 80 : 92);
}

// The coast is much wider than it is deep. Its bounding sphere reaches into
// the forest even when the whole sheet misses both the eye and the sun.
export function cullShoreLand(mesh) {
  const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position).expandByScalar(.5);
  const clip = new THREE.Matrix4(), frustum = new THREE.Frustum();
  const sunBox = new THREE.Box3();
  function begin(body, camera, shadow = false) {
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(body.matrixWorld);
    frustum.setFromProjectionMatrix(clip);
    const range = body.geometry.drawRange, count = range.count;
    if (!frustum.intersectsBox(box)) range.count = 0;
    // A long coast can straddle every plane of a diagonal shadow box and
    // still be beyond it. Test the sun's bounds on the land's axes too.
    else if (shadow && camera.isOrthographicCamera) {
      sunBox.min.setScalar(-1);
      sunBox.max.setScalar(1);
      if (!sunBox.applyMatrix4(clip.invert()).intersectsBox(box)) range.count = 0;
    }
    return count;
  }

  // Keep the hooks on each visit's meshes, never on the cached geometry.
  // The sun can see a caster behind the camera, even before its twin arrives.
  let count;
  mesh.onBeforeRender = (_renderer, _scene, camera) => { count = begin(mesh, camera); };
  mesh.onAfterRender = () => { mesh.geometry.drawRange.count = count; };
  function caster(body) {
    let shadowCount;
    body.onBeforeShadow = (_renderer, _object, _camera, sun) => { shadowCount = begin(body, sun, true); };
    body.onAfterShadow = () => { body.geometry.drawRange.count = shadowCount; };
  }
  caster(mesh);
  mesh.addEventListener('childadded', ({ child }) => { if (child.userData.isShadowTwin) caster(child); });
}

/** The shore's floor as its depth texture for the sea's colours (water.js), from the rules' land. */
const depthOnce = (() => { let t = null; return () => t ??= makeDepthTexture((x, z) => land(x, z) ?? -14); })();

export const shoreView = {
  name: 'shore',
  // The pillar of light of its fire before the Crown's bowl is lit.
  pillar: { x: (CROWN.x0 + CROWN.x1) / 2, y: CROWN.y, z: (CROWN.z0 + CROWN.z1) / 2 },
  fire: { x: (CROWN.x0 + CROWN.x1) / 2, y: CROWN.y + 1.5, z: (CROWN.z0 + CROWN.z1) / 2, reach: 230, box: { x0: BOUNDS.x0, z0: BOUNDS.z0, x1: BOUNDS.x1, z1: -300 } },
  foes: { crab: 4, drowned: 3, soldier: 1, husk: Math.max(...MIST.shades) }, files: ['husk', 'crab', 'drowned', 'tide', 'ship', 'mirel', 'nib'],
  heroPose: run => run.part === 'shore' && run.story.wheel && run.hero.state === 'move' ? { sheathed: true } : null,
  // Look along the attack, including the tail from the other wall. Keep looking that way as her head passes
  // through him: turning all the way round at arm's length put the eye into his back. His hand still wins.
  // Both runs of her back fall faster than the usual eye line. Lift that
  // line above the saddle, keeping the player's own yaw and steering.
  shot(run, rig, at) {
    const { shot } = rig;
    if (shot.hole) { shot.hole = false; shot.free = false; shot.on = 0; }
    if (run.part !== 'shore') return;
    const { x, y, z } = at;
    // As the near lip turns the eye sideways at rest the Dawn can leave a narrow
    // picture. Look more steeply over the lip, along the same heading as the stick.
    if (rig.camera.aspect < .65 && run.story.dawn === 'lying' && !run.powers.dawn) {
      const dx = HOLE.x - x, dz = HOLE.z - z, r = Math.hypot(dx, dz);
      const weight = THREE.MathUtils.clamp(Math.min((HOLE.r + .65 - r) / 4.2, (r - 1.8) / 1.8), 0, 1);
      if (weight > 0) {
        const { heading } = rig, fx = Math.sin(heading), fz = Math.cos(heading);
        const across = Math.abs(dx * fz - dz * fx);
        const side = THREE.MathUtils.smoothstep(across, 1, 3.7);
        const back = 3.9 - 1.6 * (rig.pitch - Math.PI / 10);
        shot.at.set(x - fx * back, y + 10.6 + 3.1 * side, z - fz * back);
        shot.to.set(x + fx * .8, y + 1, z + fz * .8);
        shot.lens = 58 + 17 * side;
        shot.hole = true;
        shot.free = true;
        shot.on = weight;
        return;
      }
    }
    if (run.story.fight?.state !== 'won' || run.story.fight.lift) return;
    const crest = THREE.MathUtils.smoothstep(-z, 427, 432) * THREE.MathUtils.smoothstep(53 - x, 0, 5);
    const toe = THREE.MathUtils.smoothstep(-z, 417, 421) * THREE.MathUtils.smoothstep(x, 15, 24)
      * THREE.MathUtils.smoothstep(39 - x, 0, 4);
    const weight = Math.max(crest, toe) * THREE.MathUtils.smoothstep(y, -1, .25);
    if (!weight) return;
    const { yaw } = rig, fx = Math.sin(yaw), fz = Math.cos(yaw);
    shot.at.set(x - fx * 4.5, y + 9.8, z - fz * 4.5);
    shot.to.set(x + fx * .9, y + .65, z + fz * .9);
    shot.lens = 57;
    shot.free = true;
    shot.on = weight;
  },
  room(run) {
    if (run.part !== 'shore') return null;
    const h = run.hero;
    if (run.story.fight?.lift) {
      // Keep the first flash in front of him. Turn with the climb, showing her in profile before the bowl.
      const t = THREE.MathUtils.smoothstep(run.tick - run.story.fight.lift.since, 0, 166);
      return { aim: THREE.MathUtils.lerp(Math.PI, .12, t), lens: 18 };
    }
    if (run.story.fight?.state === 'won') {
      if (h.on >= 4162 && h.on <= 4164) return { aim: h.on === 4162 ? -1.13 : 0, lens: 24 };
      if (h.y >= CROWN.y && h.z < SPOTS.bowl.z - 1 && h.fz < 0) return { aim: -1.93, lens: 22 };
    }
    if (run.story.fight?.state !== 'on') {
      // When he returns with the Dawn, look round the Crown's blind corner into the channel.
      if (!run.powers.dawn || run.story.fight?.state === 'won' || h.x < LEDGE.x1 - 4 || h.x > TRENCH.x1 ||
          h.z < TRENCH.z1 || h.z >= LEDGE.z1 || h.y > LEDGE.y + 2) return null;
      // Once past the runnel, look straight down the channel. With forward held he can skim the east
      // bank all the way down: steering back would put the eye behind the sea on that side.
      const turn = Math.max(0, (LEDGE.x1 + TRENCH.x1) / 2 - h.x);
      return { aim: Math.atan2(turn, -1.5), lens: 10 };
    }
    const e = run.enemies.find(f => f.id === run.story.fight.id);
    if (!e?.tide) return null;
    if (e.part === 2 || e.part === 1 && e.state === 'shift') {
      const burst = e.move === 'burst', target = burst && e.tide.out ? e : MOUTH;
      // Hold the mouth through the bite or stun. Follow her return under the sand,
      // then frame the wall the burst started from, even if she crosses to the other one.
      const back = e.move === 'gulp' && e.state === 'move';
      const wall = back ? THREE.MathUtils.smoothstep(e.stateTick, 0, 20)
        : burst && e.state === 'tell' ? 1 - THREE.MathUtils.smoothstep(e.stateTick, TIDE_HITS.burst / 2, e.stateTicks) : 0;
      if (!wall) return { aim: Math.atan2(target.x - h.x, Math.min(-2, target.z - h.z)), lens: 14, offsetEye: e.part === 1 ? alongBank : null };
      // Blend angles about north so the eye never swings round the long way.
      // Off the line he needs less turn and more room ahead for the landing.
      const aim = Math.atan2(target.x - h.x, Math.max(2, h.z - target.z));
      const x = (back ? e.tide.side < 0 : e.from.x < CENTER.x) ? TRENCH.x0 : TRENCH.x1;
      const gap = h.z - (back ? e.z : e.tide.landZ);
      const toWall = Math.atan2(x - h.x, Math.max(2, gap)) * (.9 - .24 * THREE.MathUtils.smoothstep(gap, 2, 5));
      return { aim: Math.PI - THREE.MathUtils.lerp(aim, toWall, wall), lens: 14 + 17 * wall };
    }
    if (run.story.fight.reached) {
      // From a deck, look back along the barrels. During the squeeze leave both ramps in sight.
      const dx = CENTER.x - h.x, dz = CENTER.z - h.z;
      // On the wall keep the eye inside the corridor; over the ramp finish climbing
      // before turning back past the barrels. Look just to one side of the brazier.
      const deck = THREE.MathUtils.smoothstep(-dz, 3, 7);
      const across = THREE.MathUtils.clamp(-dx * .09, -.6, .6) + deck * .95;
      return { aim: Math.atan2(across, dz < 7.8 ? -7 : 7), lens: 14 + 21 * THREE.MathUtils.smoothstep(dz, 4, 7.8), offsetEye: e.part === 1 ? alongBank : null };
    }
    // Turn through the open end of the trench, never through the rock at his back. As soon as the tail
    // lands the low wake is visible under him, and the eye can start back towards her next attack.
    const tail = e.state === 'tell' && e.move === 'tail' && e.stateTick <= TIDE_HITS.tail;
    const side = tail ? -e.tide.side : e.tide.side;
    const dx = side * Math.max(5, Math.abs(e.x - h.x)), dz = (tail ? e.aim.z : e.z) - h.z;
    // Beside the attacking wall look along it, across the low sweep. A full reversal here
    // outran the eye's turn limit and carried him behind the thumb on a tall screen.
    const gap = side < 0 ? h.x - TRENCH.x0 : TRENCH.x1 - h.x;
    const along = 2.4 * (1 - THREE.MathUtils.smoothstep(gap, 1, 6));
    const angle = Math.max(along, e.state === 'open' || e.state === 'stun' ? .86 : .16);
    // Always turn through the same end. Crossing the middle after the sweep must
    // not reverse the turn while the eye is coming back to her head.
    return { aim: Math.atan2(dx, Math.max(dz, angle * Math.abs(dx))), lens: 16 };
  },
  /** What the shore draws of its own all the time: the tide on the isle's sea, the floater where the rules put it. */
  build({ tinted, sea, shared, toon }, files) {
    const coast = new THREE.Group(), group = new THREE.Group(), crossing = new THREE.Group();
    coast.name = 'shore-own';
    coast.add(group, crossing);
    const decks = new THREE.Mesh(once().things, tinted('isle-plain'));
    decks.name = 'plain-shore';
    decks.castShadow = decks.receiveShadow = true;
    group.add(decks);
    // The land, with its own light on it: dark and shining under the water and where the water has just been, drying.
    const crossLight = { value: new THREE.Vector4() };
    const trenchInset = { value: -1 }, wetMax = { value: 0 }, fall = { value: 0 }, dawnOn = { value: new THREE.Vector4(HOLE.x, HOLE.y + 1.1, HOLE.z, 1) };
    const ground = new THREE.Mesh(once().land, tinted('shore-land', { head: `varying vec3 vTint; varying vec3 vN; varying float vPond;\n${TIDE}uniform float uWetMax, uFall, uTrenchInset; uniform vec4 uDawn, uCrossLight; uniform vec3 uCutHero;\n`,
      vertexHead: 'attribute vec3 _tint;\nattribute float _pond;\n', vertex: 'vTint = _tint; vN = normalize(mat3(modelMatrix) * objectNormal); vPond = _pond;',
      uniforms: { ...tide, uCrossLight: crossLight, uTrenchInset: trenchInset, uWetMax: wetMax, uDawn: dawnOn, uFall: fall, uCutHero: cutHero }, albedo: FLOOR, after: FLOOR_LIGHT }));
    ground.name = 'shore-land';
    cullShoreLand(ground);
    // The submerged banks cut windows for the camera. Preserve those cuts in the lab depth pass.
    ground.material.userData.sightCut = true;
    ground.castShadow = ground.receiveShadow = true;
    group.add(ground);
    const distant = new THREE.Mesh(once().distant, ground.material);
    distant.name = 'shore-distant';
    distant.visible = false;
    coast.add(distant);
    cullShoreLand(distant);
    // The isle's one sea carries the tide: its grid thicker over the bay, its face and depth from the rules.
    const closeSea = sea && seaGrid(4), farSea = sea && seaGrid(10);
    if (sea) {
      sea.geometry.dispose();
      sea.geometry = closeSea;
      tideSea(sea, depthOnce());
      sea.material.userData.sightCut = true;
    }
    // The Dawn on its stone at the bottom of its hole: a small sun, warm gold, until it is taken.
    const dawnBody = makeDawn(shared), dawn = dawnBody.group;
    group.add(dawn);
    const shaft = makeShaft(shared);
    crossing.add(shaft.mesh);
    const bells = makeBells(tinted), ring = makeRing(), horizon = makeHorizon(shared);
    const frame = new THREE.Mesh(frameGeometry(), cutMaterial(tinted, 'shore-bell-frame', { albedo: CUT + WOOD }));
    frame.name = 'shore-bell-frame';
    frame.castShadow = true;
    group.add(frame);
    for (const b of Object.values(bells)) group.add(b.pivot);
    // The wall's white crest as it runs in (water.js; under the floor while there is no wall).
    const crest = makeCrest();
    crest.name = 'shore-crest';
    crest.frustumCulled = false;
    group.add(ring.mesh);
    coast.add(horizon, crest);
    const floater = new THREE.Mesh(bridgeGeometry(), tinted('shore-hull', {
      head: 'varying vec3 vTint, vN, vHull;\n' + SWELL,
      vertex: 'vTint = _tint; vN = normalize(mat3(modelMatrix) * objectNormal); vHull = position;',
      after: HULL_MARK
    }));
    floater.name = 'shore-floater';
    floater.castShadow = floater.receiveShadow = true;
    coast.add(floater);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.15, .55) }));
    lantern.position.set(...LANTERN);
    lantern.name = 'shore-lantern';
    const name = nameBoards();
    floater.add(lantern, name);
    const mooring = makeMooring(tinted), pennant = makePennant(tinted);
    crossing.add(pennant.group);
    const fire = makeFires([1.55, .84, .73].map((size, i) => ({
      x: SPOTS.bowl.x + [0, -.48, .43][i], y: CROWN.y + .8, z: SPOTS.bowl.z, size
    }))).mesh;
    fire.visible = false;
    coast.add(fire);
    const folk = shoreFolk(toon, tinted, files);
    group.add(folk.group);
    const mother = makeMotherTide(files.tide, toon);
    const wrecks = narrowWrecks(files.ship, toon, tinted);
    group.add(mother.group, wrecks);
    crossing.add(mooring.group);
    const ramp = new THREE.Mesh(rampGeometry(), tinted('shore-floater'));
    ramp.name = 'shore-ramp';
    ramp.castShadow = ramp.receiveShadow = true;
    // Its bow ramp onto the old bridge's north landing (the same drawing turned round: its high end at the walk).
    const bowRamp = new THREE.Mesh(rampGeometry(), tinted('shore-floater'));
    bowRamp.name = 'shore-bow-ramp';
    bowRamp.castShadow = bowRamp.receiveShadow = true;
    crossing.add(ramp, bowRamp);
    floater.visible = ramp.visible = bowRamp.visible = mooring.visible = false;
    return {
      group: coast,
      dispose() {
        // The view disposes the attached surface with the scene.
        if (sea) (sea.geometry === closeSea ? farSea : closeSea).dispose();
      },
      /** A bell struck: it swings by how the sea took it; a ring runs over the water if it acts or waits. */
      event(e) {
        if (e.type !== 'bell' || !e.bell || !bells[e.bell]) return;
        const b = bells[e.bell], push = e.answer === 'now' ? .09 : e.answer === 'waits' ? .06 : .025;
        b.speed += push * (b.angle > 0 ? -1 : 1);
        if (e.answer !== 'none') {
          ring.age = 0;
          ring.mesh.position.set(BELLS[e.bell].x, 0, BELLS[e.bell].z);
        }
      },
      update(run, frame) {
        const s = shorePicture(run);
        // A twelve-metre overlap keeps a turn on the bank from flipping detail.
        // The two sea grids coincide at mean tide. Keep the fine band throughout
        // an ebb or a flood, even if the player flies away while it is running.
        const aboveBank = run.hero.z - BOUNDS.z1;
        const middle = s?.tide?.phase === 'middle';
        distant.visible = distantBank(run, frame.camera, s?.tide?.phase, distant.visible);
        group.visible = !distant.visible;
        // Keep the ship's silhouette throughout the flight. The ramps and
        // beacon are visible over the roofs before the sand needs its detail.
        crossing.visible = !middle || group.visible || aboveBank < 250;
        lantern.visible = name.visible = crossing.visible;
        if (sea) sea.geometry = middle ? farSea : closeSea;
        const pose = placeHull(floater, s, run.tick);
        floater.visible = ramp.visible = bowRamp.visible = !!pose;
        mooring.visible = !!pose && !s.floater.floated && s.floater.share === 0;
        crest.visible = false;
        syncWallHead(mother.wallHead, run.part === 'shore' && s?.tide ? s.fight : null, frame);
        if (!s?.tide) return;
        const l = levels(s.tide);
        crest.visible = l.crest > 0;
        tide.uVault.value = s.roofOpen ? 1 : 0;
        folk.update(run, s, frame);
        tide.uTide.value.set(l.ahead, l.behind, l.front, l.crest);
        // The sea closes behind the saddle. Bringing the surface back at zero health
        // hid the rider while the eye crossed the waterline.
        if (s.fight?.lift) {
          const k = THREE.MathUtils.smoothstep(run.hero.y - l.ahead, .8, 5);
          tide.uTideCut.value.set(THREE.MathUtils.lerp(TRENCH.x0, CENTER.x, k), TRENCH.z0,
            THREE.MathUtils.lerp(TRENCH.x1, CENTER.x, k), TRENCH.z1);
        } else if (s.fight?.state === 'won') tide.uTideCut.value.set(1, 0, -1, 0);
        else tide.uTideCut.value.set(TRENCH.x0, TRENCH.z0, TRENCH.x1, TRENCH.z1);
        cutHero.value.set(run.hero.x, run.hero.y + 1, run.hero.z);
        trenchInset.value = s.fight?.state === 'on' ? inset(s.fight) : -1;
        fire.visible = run.lit?.includes('shore');
        mother.update(run, s.fight, l.ahead, frame.hero);
        crossLight.value.copy(mother.crossFoam.value);
        const up = rise(s.fight);
        wrecks.visible = run.part === 'shore' && up > 0;
        if (wrecks.visible) wrecks.scale.y = up;
        // The bells swing out their blow, damped; the ring widens; the pointers stand where the water stands.
        for (const b of Object.values(bells)) {
          b.speed += -b.angle * .02 - b.speed * .035;
          b.angle += b.speed;
          b.pivot.rotation.x = b.angle;
        }
        ring.age++;
        ring.mesh.visible = ring.age < 150;
        if (ring.mesh.visible) {
          const k = ring.age / 150;
          ring.mesh.scale.setScalar(4 + k * 70);
          ring.mesh.position.y = l.ahead + .05;
          ring.mesh.material.uniforms.uFade.value = (1 - k) * (1 - k);
        }
        // The white line far out from the moment the sea lies out, thin, growing to the warning.
        const lying = stage(s.tide), out = s.tide.phase === 'low' && (lying === 'out' || lying === 'warn');
        horizon.visible = out;
        if (out) {
          const grow = Math.min(1, s.tide.t / TIMES_WARN);
          horizon.material.uniforms.uGrow.value = grow;
          // On the open sea past the tide's box (its level is the sea's own), so the bay's low floor hides nothing of it.
          horizon.scale.y = .5 + grow * 2.6;
          horizon.position.y = .1;
        }
        // The highest the water stood lately, falling slowly: what lies between it and the water now is wet sand drying.
        wetMax.value = Math.max(l.behind, l.ahead, wetMax.value - 1 / (60 * 25));
        // Water falling over the gut's lips while the bay runs out; a trickle once it lies out.
        const now = stage(s.tide), wantFall = now === 'ebb' ? 1 : now === 'out' ? .3 : 0;
        fall.value += (wantFall - fall.value) * .02;
        dawn.visible = s.dawn !== 'taken';
        if (dawn.visible) dawnBody.update(run.tick ?? 0);
        pennant.flag.rotation.y = Math.sin((run.tick ?? 0) * .045) * .35 + Math.sin((run.tick ?? 0) * .13) * .1;
        // The Dawn's light while it lies there; its shaft full while the hole stands out of the water.
        dawnOn.value.w = dawn.visible ? 1 : 0;
        const over = levels(s.tide).ahead;
        const reach = middle && distant.visible ? 1 - THREE.MathUtils.smoothstep(aboveBank, 195, 245) : 1;
        shaft.on.value = dawn.visible ? reach * (1 - .7 * Math.min(1, Math.max(0, (over - HOLE.rim) / 4))) : 0;
        shaft.mesh.visible = shaft.on.value > 0;
        shaft.out.value += ((['ebb', 'out', 'warn'].includes(now) ? 1 : 0) - shaft.out.value) * .02;
        shaft.glow.visible = shaft.out.value > .01;
        if (pose) {
          if (mooring.visible) mooring.lay(floater.position);
          // The ramp where the rules lay it: its slope's length, raised at its floater end.
          for (const [mesh, end] of [[ramp, 'stern'], [bowRamp, 'bow']]) {
            const r = rampPose(pose, end);
            mesh.position.set(r.x, r.y, r.z);
            mesh.rotation.set(r.pitch, -pose.yaw - Math.PI / 2, 0, 'YXZ');
            mesh.scale.set(1, 1, RAMP_RUN / Math.cos(r.pitch));
          }
        }
      }
    };
  },
  /** The gold light in the Dawn's hole (where to go, seen at low water from the bars); the Crown's bowl when lit. */
  lights(run) {
    const s = shorePicture(run), out = [];
    if (s && Math.abs(run.hero.x + 140) < 25 && run.hero.z < -414) {
      out.push({ x:-146, y:-5, z:-432, r:10, strength:2.5, color:[1,.63,.28], steady:true },
        { x:-135, y:-3, z:-432, r:11, strength:2, color:[.25,.81,1], steady:true });
    }
    if (s && s.dawn !== 'taken') out.push({ x: HOLE.x, y: HOLE.y + 1.4, z: HOLE.z, r: 12, strength: 2, color: [1, .78, .4], steady: true });
    // The lantern at the floater's bow: its far end, seen from the bar.
    const hull = { position: new THREE.Vector3(), rotation: new THREE.Euler() };
    if (placeHull(hull, s, run.tick)) {
      const { x, y, z } = new THREE.Vector3(...LANTERN).applyEuler(hull.rotation).add(hull.position);
      out.push({ x, y, z, r: 6, strength: 1.2, color: [1, .78, .45] });
    }
    return out;
  },
  /** The shore's walls stand close to its ways (the causeway, the tower's rock, the floater's hull and ramp, the wrecks):
   * against one at his back the eye goes aside round him rather than over his head (src/camera.js swingTight; the
   * first blind player saw his own hair there). */
  swingTight: run => run.part === 'shore',
  // The ramp is four metres wide. As in the cave, its rock has only inside faces. Give the eye room
  // behind those faces even when he turns across the slope, keeping the floor under his feet solid.
  soft(x, y, z, run) {
    if (run?.part !== 'shore') return false;
    const h = run.hero;
    if (h.y > LEDGE.y + 3 || y < h.y + .45) return false;
    // The near wall is cut away. Leave room for the full portrait boom behind it, out to the
    // edge of the backing plane in water.js. At 5 m the eye climbed and lost the opposite swell.
    const distance = Math.hypot(x - h.x, z - h.z);
    if (run.story.fight?.state === 'on') return distance <= 11;
    if (distance > 5) return false;
    const approach = h.x >= LEDGE.x0 && h.x <= TRENCH.x1 && h.z < LEDGE.z1 && h.z >= TRENCH.z1;
    // Include the eye's half-metre margin (isle/camera.js NEAR). Landing against the east cliff would
    // otherwise pull the camera into his hood even before the slope reaches the Crown.
    const rock = (x >= TRENCH.x1 - .5 && z < LEDGE.z1 - 1) || (z <= CROWN.z1 + 1 && x <= LEDGE.x1 + 1);
    return approach && rock;
  },
  /** While the flood carries the floater across, and while the ebb runs out from under her lying across the gut (the
   * great bell's blow: on a tall screen she stood out of the picture behind the bell), the eye offers her once from the
   * tower's deck, eased; his hand wins. */
  vista(run) {
    const s = notesOf(run), h = run.hero, f = s?.floater;
    if (run.part !== 'shore' || !f || !f.pose || h.air) return null;
    const carried = !f.floated && f.share > 0, bared = f.floated && stage(s.tide) === 'ebb' && s.dawn !== 'taken';
    if (!carried && !bared) return null;
    if (Math.abs(h.y - TOWER.deck) > .5 || Math.hypot(h.x - TOWER.x, h.z - TOWER.z) > 7) return null;
    // Bared, she and the gold light beyond her stand in one look (from the deck they lie on nearly one line): the eye
    // aims between them, "over her, to there".
    const x = bared ? (f.pose.x + HOLE.x) / 2 : f.pose.x, z = bared ? (f.pose.z + HOLE.z) / 2 : f.pose.z;
    return { aim: Math.atan2(x - h.x, z - h.z), up: bared ? VISTA_UP : 0 };
  },
  /** The eye keeps out of the decks and the Crown Rock (the eye grid comes with the full picture). */
  eyeBlock(x, y, z) {
    // Do not pass through the cliff's seaward face while looking in from its side.
    if (x >= TRENCH.x1 - .5 && x <= TRENCH.x1 + 5 && z >= LEDGE.z1 - 1 && z < LEDGE.z1) return true;
    if (x >= CROWN.x0 && x <= CROWN.x1 && z >= CROWN.z0 && z <= CROWN.z1 && y < CROWN.y + .5) return true;
    if (Math.abs(x - TOWER.x) <= 4.5 && z >= TOWER.z - 5 && z <= TOWER.z - 1 && y < TOWER.deck + .3 && y > TOWER.rock) return true;
    return false;
  }
};
export { LEDGE, HALL, TIDE };
