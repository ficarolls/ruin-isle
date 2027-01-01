// The picture of the world's things (src/toys.js): what stands, leans, falls, burns, hisses, rolls and breaks.
// Few draws for all of it: one mesh for every thing of a place (each vertex knows its thing; a small state texture
// moves, tilts, chars and lights each one), one for the flames, one for the grass with its memory texture, one for the
// debris, one for the black smoke, and a cannon ball while it flies. Splinters, sparks and dust are only picture:
// the debris here and the shared particles of effects.js. The rules never read any of it.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { depth, shared } from './light.js';
import { GOLD, burst, glowing, rand } from './effects.js';
import { CELL, KINDS, dirOf, indexOf, placeOf, whole } from '../toys.js';

// ---------------------------------------------------------------- colours: grey world, warm wood, gold fire

const WOOD = [.36, .22, .12], WOOD_DARK = [.21, .13, .08], WOOD_PALE = [.48, .33, .2];
const CLAY = [.64, .47, .36], CLAY_DARK = [.48, .33, .25], CRUST = [.66, .41, .19], CRUMB = [.86, .72, .5];
const STONE = [.36, .36, .38], STONE_DARK = [.3, .3, .33], PALE_STONE = [.62, .61, .58];
const IRON = [.17, .17, .19], ROPE = [.62, .54, .38], LEAF = [.36, .45, .31], LEAF_DARK = [.26, .34, .24], BARK = [.33, .25, .2];
// The forest's own small trees (the felling, the glade): gold crowns as the wood's own (isle-wood's gold leaves); green
// read as grey balloons in its teal shade.
const MOSS_LEAF = [.66, .48, .18], MOSS_LEAF_DARK = [.5, .34, .12];
const CRYSTAL = [.52, .72, .92], CRYSTAL_ROSE = [.95, .62, .86], DULL = [.42, .4, .46], GOURD = [.3, .33, .2], GOURD_DARK = [.2, .22, .14], GRASS = [.26, .34, .19];
// Parts a vertex may be: what the shader does with it.
const PLAIN = 0, CHAR = 1, SHINE = 2, SEAM = 3, CRACK = 4, FIRE_BOWL = 5, LEAVES = 6, TRUNK = 7, LAMP = 8;
// A separate mark within the CHAR band keeps the same burn and glow as wood.
const THORN = 1.25;
const ROWS = 3, SLOTS = 256, STATIC = SLOTS - 1;
const hallBell = thing => thing.kind === 'cluster' && thing.fight === 'listener';
const BELL = SHINE + .25; // Same crystal light, with a gap for the hero.

// ---------------------------------------------------------------- shapes, built once

/** One piece: a geometry placed in its thing's frame, with a tint, a part and the height it turns about. */
function shaped(geometry, tint, part = PLAIN) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const n = g.attributes.position.count;
  g.setAttribute('aTint', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => tint).flat(), 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(part), 1));
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'aTint', 'aPart'].includes(name)) g.deleteAttribute(name);
  return g;
}
/** A piece that goes as one when a fire's front passes `height`: a lump of leaves burns away whole, shadow and all. */
function centred(g, height) {
  g.userData.centre = height;
  return g;
}
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
const cyl = (r0, r1, h, n = 10, y = 0) => new THREE.CylinderGeometry(r1, r0, h, n).translate(0, y + h / 2, 0);
/** A soft round lump: smooth normals, so the toon light rounds it instead of cutting facets. */
/** The forest's things are many on one screen (isle-forest): their rounded parts at a lower detail. */
const FOREST = thing => thing.id >= 2000 && thing.id < 3000;
/** The hunt's things by the forest road (isle-hunt, src/levels/isle/hunt-things.js): the woodcutter's yard. */
const HUNT_YARD = thing => thing.id >= 1900 && thing.id < 1990;
function blob(r, x, y, z, detail = 2) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(r, detail).deleteAttribute('uv').deleteAttribute('normal'));
  return g.translate(x, y, z);
}
function lathe(profile, n = 14) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n);
}
/** A small seeded wobble, so no two crowns or stones are alike yet each is the same every time. */
function wobble(geometry, seed, amount) {
  const p = geometry.attributes.position;
  geometry.computeBoundingBox();
  const c = geometry.boundingBox.getCenter(new THREE.Vector3());
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - c.x, y = p.getY(i) - c.y, z = p.getZ(i) - c.z;
    const k = Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 - seed * 1.3) * Math.sin(y * 2.3 + seed * .7);
    p.setXYZ(i, c.x + x * (1 + k * amount), c.y + y * (1 + k * amount * .6), c.z + z * (1 + k * amount));
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** The pieces of one kind of thing, in its own frame (foot at 0, y up). `pivot` is the height it turns about. */
function shapeOf(thing) {
  const s = (thing.id * 7.13) % 6.28;
  switch (thing.kind) {
    case 'crate': return [
      shaped(box(.96, .96, .96), WOOD, CHAR),
      ...[-1, 1].flatMap(a => [shaped(box(1.02, .12, .12, 0, .02, a * .45), WOOD_DARK, CHAR), shaped(box(1.02, .12, .12, 0, .84, a * .45), WOOD_DARK, CHAR),
        shaped(box(.12, .12, 1.02, a * .45, .02, 0), WOOD_DARK, CHAR), shaped(box(.12, .12, 1.02, a * .45, .84, 0), WOOD_DARK, CHAR)]),
      // A diagonal brace on each side, as crates have.
      ...[-1, 1].map(a => shaped(new THREE.BoxGeometry(.05, .11, 1.18).rotateX(-.78).translate(a * .5, .48, 0), WOOD_PALE, CHAR))
    ];
    case 'fence': {
      const half = thing.length / 2;
      return [-half, 0, half].map(x => shaped(box(.16, 1.15, .16, x), WOOD_DARK, CHAR))
        .concat([.4, .85].map(y => shaped(box(thing.length + .2, .12, .07, 0, y), WOOD, CHAR)));
    }
    case 'barrel': {
      const body = lathe([[.36, -.5], [.44, -.25], [.46, 0], [.44, .25], [.36, .5]], 14);
      const lying = g => g.rotateZ(Math.PI / 2).translate(0, .46, 0);
      // Hoops round the body: made upright with it, then both laid down together.
      return [shaped(lying(body), WOOD, CHAR), ...[-.33, 0, .33].map(y => shaped(lying(new THREE.TorusGeometry(y ? .445 : .47, .03, 5, 18).rotateX(Math.PI / 2).translate(0, y, 0)), IRON))];
    }
    // A round loaf: a low dome of crust, a little long.
    case 'loaf': return [shaped(lathe([[0, 0], [.17, .005], [.2, .06], [.17, .15], [.09, .2], [0, .215]], 10).scale(1.15, 1, .85), CRUST)];
    case 'pot': return [shaped(lathe([[.0, 0], [.18, .02], [.3, .22], [.27, .48], [.15, .62], [.17, .7], [.13, .7]], 12), CLAY), shaped(cyl(.17, .17, .03, 12, .66), CLAY_DARK)];
    case 'bush': return [0, 1, 2, 3].map(i => shaped(wobble(blob(.45 + (i % 2) * .15, Math.cos(i * 2.1 + s) * .35, .45 + (i % 3) * .18, Math.sin(i * 2.1 + s) * .35), s + i, .18), i % 2 ? LEAF : LEAF_DARK, CHAR));
    case 'tree': {
      const trunk = wobble(cyl(.44, .2, 5.8, 10), s, .06);
      const crowns = [[0, 6.4, 0, 2.1], [1.2, 5.7, .5, 1.5], [-1.1, 6, -.6, 1.6], [.3, 7.9, -.3, 1.4], [-.4, 5.3, 1.2, 1.3], [.8, 6.8, -1.1, 1.3], [-.9, 7.3, .6, 1.2]];
      return [shaped(trunk, BARK, TRUNK), shaped(cyl(.12, .07, 1.6, 6).rotateZ(.7).translate(.4, 3.6, 0), BARK, TRUNK),
        ...crowns.map(([x, y, z, r], i) => centred(shaped(wobble(blob(r, x, y, z, FOREST(thing) ? 1 : 2), s + i, .14),
          FOREST(thing) ? i % 2 ? MOSS_LEAF_DARK : MOSS_LEAF : i % 2 ? LEAF_DARK : LEAF, LEAVES), y - r * .3))];
    }
    case 'column': return [
      shaped(box(1.7, .35, 1.7), STONE_DARK), shaped(wobble(cyl(.66, .6, 5.2, 12, .35), s, .015), PALE_STONE, CRACK),
      shaped(box(1.6, .45, 1.6, 0, 5.55), STONE_DARK)
    ];
    case 'rope': {
      const pieces = [shaped(cyl(.09, .07, 1.5, 6), WOOD_DARK)];
      // The woodcutter's frame: a tall post and a beam out over the road, the rope over it to the bundle.
      if (HUNT_YARD(thing) && thing.path.length > 2) {
        const top = new THREE.Vector3(...thing.path[1]).sub(new THREE.Vector3(thing.x, thing.y, thing.z)).setY(thing.path[1][1] - thing.y + .12);
        const end = new THREE.Vector3(...thing.path[2]).sub(new THREE.Vector3(thing.x, thing.y, thing.z)).setY(top.y);
        pieces.push(shaped(cyl(.14, .11, top.y + .2, 7), WOOD_DARK), shaped(new THREE.TubeGeometry(new THREE.LineCurve3(top.clone().setY(top.y - .1), end.clone().multiplyScalar(1.15).setY(top.y)), 2, .1, 6), WOOD_DARK),
          shaped(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(0, top.y - 1.1, 0), top.clone().lerp(end, .35).setY(top.y - .05)), 2, .06, 5), WOOD));
      }
      for (let i = 1; i < thing.path.length; i++) {
        const a = new THREE.Vector3(...thing.path[i - 1]).sub(new THREE.Vector3(thing.x, thing.y, thing.z));
        const b = new THREE.Vector3(...thing.path[i]).sub(new THREE.Vector3(thing.x, thing.y, thing.z));
        pieces.push(shaped(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 2, .035, 4), ROPE, CHAR));
      }
      return pieces;
    }
    // The woodcutter's load: a bundle of logs bound with rope, hung by its sling (one cut at the post drops it).
    case 'load': if (HUNT_YARD(thing)) return [[-.44, .22], [0, .22], [.44, .22], [-.22, .6], [.22, .6], [0, .98]].map(([z, y], i) =>
      shaped(wobble(cyl(.23, .21, 2.6, 8).rotateZ(Math.PI / 2).translate(1.3, y - .02, z), s + i, .03), i % 2 ? BARK : WOOD))
      .concat([-.75, .75].map(x => shaped(box(.08, 1.26, 1.04, x, -.04), ROPE, CHAR)), [shaped(cyl(.04, .04, .5, 5, 1.1), ROPE, CHAR)]);
      return [shaped(wobble(box(1.2, 1.2, 1.2), s, .04), STONE_DARK), shaped(box(1.26, .1, 1.26, 0, .25), IRON), shaped(box(1.26, .1, 1.26, 0, .85), IRON),
      shaped(new THREE.TorusGeometry(.16, .035, 5, 10).translate(0, 1.3, 0), IRON)];
    case 'stone': {
      const rock = wobble(new THREE.DodecahedronGeometry(.95, 1).scale(1, .85, .9).translate(0, .78, 0), s, .12);
      return [shaped(rock, STONE, CRACK)];
    }
    // A cracked stone filling a gap in a wall to its top; a plain wooden door (the road check's planted fault).
    case 'wallstone': return [shaped(wobble(box(1.5, 2.4, .66, 0, 0, 0).rotateY(thing.turn ?? 0), s, .06), STONE, CRACK)];
    case 'crystal': return [0, 1, 2].map(i => shaped(new THREE.OctahedronGeometry(.3 - i * .06, 0).scale(1, 3.4 - i * .6, 1)
      .rotateZ((i - 1) * .32).rotateY(s + i * 2).translate((i - 1) * .22, .9 - i * .12, (i % 2) * .15), CRYSTAL, SHINE));
    // The cave's (isle-cave): a cluster of shards round a tall one, `size` its height in metres, `family` its colour
    // (rose on the road, blue aside); a prism in its socket; the dull crystal, grey and clouded.
    case 'cluster': {
      const h = thing.size ?? 2.4, colour = thing.family === 'blue' ? CRYSTAL : CRYSTAL_ROSE;
      const part = hallBell(thing) ? BELL : SHINE;
      return [0, 1, 2, 3, 4].map(i => {
        const k = i ? .45 + .12 * ((i * 7) % 4) : 1, a = s * 3 + i * 1.256, r = i ? .45 + .1 * (i % 2) : 0;
        return shaped(new THREE.OctahedronGeometry(.16 * h * k, 0).scale(1, 2.6, 1).translate(0, .42 * h * k, 0)
          .rotateZ(i ? (i % 2 ? .38 : -.34) : .06).rotateY(a).translate(Math.cos(a) * r * h * .3, 0, Math.sin(a) * r * h * .3), colour, part);
      });
    }
    case 'prism': return [shaped(cyl(.42, .5, 1.5, 6, .3), CRYSTAL_ROSE, SHINE), shaped(cyl(.62, .66, .3, 8, 0), STONE_DARK)];
    case 'dull': return [0, 1, 2].map(i => shaped(new THREE.OctahedronGeometry(.62 - i * .12, 0).scale(1, 2.2 - i * .3, 1)
      .rotateZ((i - 1) * .3).rotateY(s + i * 2).translate((i - 1) * .4, 1.1 - i * .2, (i % 2) * .3), DULL, PLAIN));
    case 'gourd': return [shaped(wobble(lathe([[0, 0], [.32, .06], [.46, .3], [.44, .52], [.28, .74], [.05, .8]], 12), s, .05), GOURD, SEAM),
      shaped(cyl(.05, .03, .22, 5, .76).rotateZ(.4), WOOD_DARK)];
    case 'cannon': {
      const turn = g => g.rotateY(Math.atan2(thing.fx, thing.fz));
      // Deck guns fire level, from the ruled muzzle 1.3 m ahead and .8 m up.
      const barrel = thing.checkFlight ? cyl(.34, .29, 2.2, 12).rotateX(Math.PI / 2).translate(0, .8, -.9)
        : cyl(.42, .3, 2.5, 12).rotateX(Math.PI / 2 - .18).translate(0, .78, -.9);
      return [shaped(turn(barrel), IRON),
        shaped(turn(box(1.1, .35, 1.7, 0, .15)), WOOD_DARK), ...[-.62, .62].map(x => shaped(turn(new THREE.TorusGeometry(.42, .1, 6, 14).rotateY(Math.PI / 2).translate(x, .45, .2)), WOOD)),
        shaped(turn(cyl(.04, .03, .35, 4, 1.05).translate(0, 0, .3)), ROPE)];
    }
    case 'brazier': return [shaped(cyl(.12, .1, .65, 6), IRON), shaped(lathe([[.1, .6], [.38, .72], [.46, .92], [.4, .95]], 12), IRON, FIRE_BOWL)];
    case 'post': return [shaped(cyl(.2, .17, thing.h, 8), WOOD_DARK)];
    case 'seesaw': {
      const along = thing.axis === 'x';
      return [shaped(along ? box(thing.length, .16, thing.width, 0, .42) : box(thing.width, .16, thing.length, 0, .42), WOOD_PALE)];
    }
    case 'smoke': return [];
    // The forest's (isle-forest), plain until its picture step: a dead tree bare and pale, a mushroom's cap, a mat of
    // moss, a clump of thorns, a bed of embers.
    case 'deadwood': {
      // It leans the way it will fall (`lean`, a direction of 16): the riddle shows where the bridge for the fire lies.
      const lean = (thing.lean ?? 0) * Math.PI / 8, tilt = g => g.rotateZ(.2).rotateY(Math.PI - lean);
      return [shaped(tilt(wobble(cyl(.46, .16, 7.6, 8), s, .08)), WOOD_PALE, TRUNK),
        shaped(tilt(cyl(.1, .05, 2, 5).rotateZ(-.8).translate(-.6, 4.8, 0)), WOOD_PALE, TRUNK), shaped(tilt(cyl(.08, .04, 1.6, 5).rotateZ(.9).translate(.5, 5.6, .2)), WOOD_PALE, TRUNK)];
    }
    // A mushroom must be seen before it throws (the first blind player never saw one): a wide bright cap with pale spots.
    case 'mushroom': return [shaped(cyl(.4, .32, .3, 8), PALE_STONE), shaped(wobble(blob(1.15, 0, .3, 0, 1).scale(1, .34, 1), s, .06), [.95, .45, .12], LAMP),
      ...[0, 1, 2, 3, 4].map(i => shaped(wobble(blob(.13, Math.cos(i * 1.26 + s) * .62, .47, Math.sin(i * 1.26 + s) * .62, 0), s + i, .01), [.98, .9, .74]))];
    // Wet moss is dark green and stands up in a soft hump: what stops the fire reads at once.
    case 'moss': return [0, 1, 2].map(i => shaped(wobble(blob(.62 - i * .1, Math.cos(i * 2.3 + s) * .35, .22 + i * .08, Math.sin(i * 2.3 + s) * .35, 1), s + i, .14), i % 2 ? [.05, .2, .09] : [.08, .26, .12]));
    // Thorns: dark, spiky, dry: what burns.
    // A bramble: a dark knot of stems bristling with pale spikes (what looks like thorns must be thorns; round soft blobs
    // read as grey balloons in the forest's shade).
    case 'thorn': {
      const knot = [0, 1].map(i => shaped(wobble(blob(.5 + i * .12, Math.cos(i * 2.1 + s) * .2, .6 + i * .5, Math.sin(i * 2.1 + s) * .2, 1), s + i, .3), [.2, .13, .08], THORN));
      const spikes = Array.from({ length: 14 }, (_, i) => {
        const a = i * 2.399 + s, up = .25 + (i % 5) * .32, out = new THREE.Vector3(Math.cos(a), .35 + (i % 3) * .25, Math.sin(a)).normalize();
        const g = cyl(.07, 0, .55 + (i % 4) * .12, 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out))
          .translate(Math.cos(a) * .45, up + .2, Math.sin(a) * .45);
        return shaped(g, [.72, .6, .4], THORN);
      });
      return [...knot, ...spikes];
    }
    // A bed of embers: a low heap of glowing coals.
    case 'embers': return [shaped(wobble(blob(1, 0, .02, 0), s, .2).scale(1, .22, 1), [.3, .12, .05], FIRE_BOWL)];
    default: return [shaped(box(.6, .6, .6), STONE)];
  }
}

/** Pieces that never move, drawn in the static slot: feet, beams, stakes. */
function fixedOf(thing, byId) {
  const at = v => new THREE.Vector3(...v);
  switch (thing.kind) {
    case 'seesaw': {
      const g = new THREE.CylinderGeometry(.5, .5, thing.width * .8, 3).rotateX(Math.PI / 2);
      if (thing.axis === 'x') g.rotateY(0); else g.rotateY(Math.PI / 2);
      return [shaped(g.translate(thing.x, thing.y + .25, thing.z), STONE_DARK)];
    }
    case 'post': {
      const out = [];
      if (thing.beam) {
        const other = byId.get(thing.beam), a = at([thing.x, thing.y + thing.h - .1, thing.z]), b = at([other.x, other.y + other.h - .1, other.z]);
        out.push(shaped(new THREE.BoxGeometry(.3, .3, a.distanceTo(b) + .5).lookAt(b.clone().sub(a)).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), WOOD));
      }
      if (thing.arm) {
        const a = at([thing.x, thing.y + thing.h - .1, thing.z]), b = at([thing.arm[0], thing.y + thing.h - .1, thing.arm[1]]);
        out.push(shaped(new THREE.BoxGeometry(.26, .26, a.distanceTo(b) + .4).lookAt(b.clone().sub(a)).translate((a.x + b.x) / 2, a.y, (a.z + b.z) / 2), WOOD));
      }
      return out;
    }
    default: return [];
  }
}

// ---------------------------------------------------------------- the shader of the things

const THINGS_HEAD = /* glsl */`
attribute vec3 aTint; attribute float aPart; attribute float aSlot; attribute float aPivot; attribute float aCentre;
uniform highp sampler2D uToys;
vec4 toyRow(int r) { return texelFetch(uToys, ivec2(int(aSlot), r), 0); }
// Yaw about y, then a tilt toward the fall direction about the pivot height.
mat3 toyTurn(vec4 b, vec4 c) {
  float cy = cos(c.x), sy = sin(c.x);
  mat3 yaw = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy);
  vec3 d = vec3(cos(b.y), 0., sin(b.y)), k = normalize(vec3(d.z, 0., -d.x));
  float a = b.x, ca = cos(a), sa = sin(a);
  mat3 K = mat3(0., k.z, -k.y, -k.z, 0., k.x, k.y, -k.x, 0.);
  mat3 tilt = mat3(1.) + sa * K + (1. - ca) * K * K;
  return tilt * yaw;
}
`;
const THINGS_NORMAL = /* glsl */`
vec4 toyA = toyRow(0), toyB = toyRow(1), toyC = toyRow(2);
mat3 toyM = toyTurn(toyB, toyC);
objectNormal = toyM * objectNormal;`;
const THINGS_VERTEX = /* glsl */`
vLocal = transformed;
// Each lump of leaves goes whole once the fire's front has passed its middle; burnt out, none is left. The fragment
// eats the lump raggedly before that; this keeps the shadow honest.
if (aPart > 5.5 && aPart < 6.5 && toyB.z > 0. && (toyB.z > 1.5 || mix(-1., 9.8, toyB.z) > aCentre + .5)) transformed = vec3(0., -.5, 0.);
vec3 toyP = toyM * (transformed - vec3(0., aPivot, 0.)) + vec3(0., aPivot, 0.);
toyP *= 1. + toyC.w;
toyP.y *= toyC.y;
transformed = toyA.w > .5 ? toyP + toyA.xyz + vec3(0., toyC.z, 0.) : vec3(0., -1e4, 0.);
vTint = aTint; vPart = aPart; vHeat = toyB.z; vGlow = toyB.w;`;
const THINGS_SHADOW = /* glsl */`
vec4 toyA = toyRow(0), toyB = toyRow(1), toyC = toyRow(2);
mat3 toyM = toyTurn(toyB, toyC);
${THINGS_VERTEX}`;
const THINGS_ALBEDO = /* glsl */`
// The long hunt camera passes under the hanging logs. Fade the pieces against the lens.
if (uSee.w > 0. && hash1(floor(gl_FragCoord.xy)) > smoothstep(2., 6., length(vAt - cameraPosition))) discard;
vec3 c = vTint * (.92 + .16 * vnoise(vAt.xz * 3.1 + vAt.y * 2.3));
// Keep a narrow sight line through thorns between the eye and Tavi, even before ignition; and through the crown of a
// felled tree (glow 1), which lies as high as he stands.
if ((vPart > 1.125 && vPart < 1.5) || (vPart > 5.5 && vPart < 6.5 && vGlow > .5)) {
  vec3 line = uThorn.xyz - cameraPosition;
  vec3 ray = vAt - cameraPosition;
  float t = dot(ray, line) / max(dot(line, line), .0001);
  if (t > 0. && t < 1.) {
    vec3 offset = (ray - line * t) / t;
    float rim = length(offset * vec3(1., .54, 1.));
    if (rim < .43 || (rim < .63 && hash1(floor(gl_FragCoord.xy)) > smoothstep(.43, .63, rim))) discard;
  }
}
// Burning wood chars from the bottom up and its cracks glow gold.
if (vPart > .5 && vPart < 1.5 && vHeat > 0.) {
  float n = vnoise(vAt.xz * 11. + vAt.y * 9. + uTime * .9), m = vnoise(vAt.xz * 2.3 - vAt.y * 1.7);
  c = mix(c, vec3(.06, .05, .045), smoothstep(.0, .7, vHeat) * (.7 + .3 * m));
  glow = vec3(2.1, 1.2, .4) * vHeat * smoothstep(.72, .9, n) * (.5 + .5 * m) * (.7 + .3 * sin(uTime * 9. + vAt.y * 3.));
}
// A felled forest tree (glow 1): its leaves dry to a pale gold, mottled.
if (vPart > 5.5 && vPart < 6.5 && vGlow > .5) c = mix(c, vec3(.62, .47, .2) * (.85 + .3 * vnoise(vAt.xz * 3. + vAt.y * 2.)), .85);
// A tree's fire climbs from its foot (heat 0..1 is the front, 2 burnt out): black bark below a bright ragged edge that
// eats upward; above it the leaves are still green until it reaches them, and then they are gone.
if (vPart > 5.5 && vHeat > 0.) {
  float front = vHeat > 1.5 ? 99. : mix(-1., 9.8, vHeat);
  float n = vnoise(vAt.xz * 6. + vLocal.y * 4. + uTime * 1.6);
  float edge = front + (n - .5) * 1.2 - vLocal.y;
  // Leaves the front has passed are gone, with a ragged edge.
  if (vPart < 6.5 && edge > .35) discard;
  c = mix(c, vec3(.05, .04, .035), smoothstep(-.6, .15, edge));
  glow = vHeat > 1.5 ? vec3(0.) : vec3(2.4, 1.4, .45) * (1. - smoothstep(.0, .5, abs(edge))) * (.75 + .25 * sin(uTime * 11. + vLocal.y * 3.));
  glow += vHeat > 1.5 ? vec3(0.) : vec3(1.5, .75, .22) * smoothstep(.78, .93, vnoise(vAt.xz * 14. + vLocal.y * 12. + uTime)) * step(0., edge) * (1. - smoothstep(0., 3., edge));
}
// A crystal: pale, lit from within; warm when fire touched it, bright for a minute after the Dawn.
if (vPart > 1.5 && vPart < 2.5) {
  // A hall bell can sit on the eye line even with its column cut away.
  // Project its facets onto the plane of his chest, keeping the lit rim.
  if (vPart > 2.125) {
    vec3 hero = (viewMatrix * vec4(uThorn.xyz, 1.)).xyz;
    vec3 shard = (viewMatrix * vec4(vAt, 1.)).xyz;
    if (hero.z < shard.z && shard.z < 0.) {
      vec2 gap = shard.xy * (hero.z / shard.z) - hero.xy;
      float rim = length(gap * vec2(1., .54));
      if (rim < .46 || (rim < .68 && hash1(floor(gl_FragCoord.xy)) > smoothstep(.46, .68, rim))) discard;
    }
  }
  float edge = pow(1. - abs(dot(n, v)), 2.);
  c = mix(c, vec3(.85, .95, 1.), edge * .5);
  // A rose crystal (the cave's road) glows its own rose; the others the old pale blue.
  vec3 cold = c.r > c.b ? c * vec3(.9, .5, .8) : vec3(.25, .45, .7);
  glow = mix(cold, vec3(1.6, 1.1, .55), step(.4, vHeat)) * (.25 + edge * .6 + vGlow * 1.8);
}
// The seams of a heat-gourd: gold that wakes as its fuse burns.
if (vPart > 2.5 && vPart < 3.5) {
  float seam = 1. - smoothstep(.03, .1, abs(fract(atan(vLocal.x, vLocal.z) * 1.91) - .5));
  c = mix(c, vec3(.36, .38, .28) * .7, seam);
  glow = vec3(1.9, 1.2, .4) * seam * (.55 + vGlow * 2.4) + vec3(.5, .3, .08) * (1. - seam) * vGlow;
}
// A light crack in stone: it tells that this one breaks under a heavy blow.
if (vPart > 3.5 && vPart < 4.5) {
  // One or two thin veins down one side, not marble all over.
  vec3 q = vLocal * vec3(1.6, .7, 1.6);
  float side = smoothstep(.35, .75, vnoise(vec2(atan(vLocal.x, vLocal.z) * 1.3, 3.1)));
  float crack = (1. - smoothstep(.0, .02, abs(vnoise(vec2(atan(vLocal.x, vLocal.z) * 2.2 + q.y * .5, q.y * .9)) - .5) - .004)) * side;
  c = mix(c, vec3(.95, .92, .84), crack * .8);
  glow = vec3(.35, .3, .18) * crack * (.4 + vGlow);
}
if (vPart > 4.5 && vPart < 5.5) glow = vec3(1.6, 1., .35) * smoothstep(.85, .95, vLocal.y) * .6;
// A lamp (the forest's mushrooms): its own warm light, which the ash of an unlit place does not take.
if (vPart > 7.5) glow = vTint * .85;
diffuseColor.rgb = c;`;

// ---------------------------------------------------------------- flames

function makeFlames(count) {
  const quad = new THREE.PlaneGeometry(1, 1.6).translate(0, .8, 0), geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aAt', at);
  const material = new THREE.ShaderMaterial({
    ...glowing,
    uniforms: { uTime: { value: 0 }, uNightGlow: shared.uNightGlow, uThorn: shared.uSee },
    vertexShader: /* glsl */`
attribute vec4 aAt; varying vec2 vP; varying float vSeed;
uniform vec4 uThorn; varying vec2 vGap;
void main() {
  vP = position.xy; vSeed = fract(abs(aAt.w) * 13.7);
  float size = floor(abs(aAt.w)) / 100.;
  vec4 c = viewMatrix * vec4(aAt.xyz, 1.);
  c.xy += vec2(position.x, position.y) * size;
  // A thorn's flame is a separate billboard. Keep the same gap through its bright core.
  vGap = vec2(2.);
  if (aAt.w < 0.) {
    vec3 hero = (viewMatrix * vec4(uThorn.xyz, 1.)).xyz;
    if (hero.z < c.z && c.z < 0.) vGap = (c.xy * (hero.z / c.z) - hero.xy) * vec2(1., .54);
  }
  gl_Position = projectionMatrix * c;
}`,
    fragmentShader: /* glsl */`
varying vec2 vP, vGap; varying float vSeed; uniform float uTime, uNightGlow;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = vP; float y = p.y / 1.6;
  float t = uTime * 2.4 + vSeed * 9.;
  float wob = (n(vec2(p.x * 3. + vSeed * 7., y * 4. - t)) - .5) * .5 * y;
  float body = 1. - smoothstep(.0, .5 * (1. - y * .85), abs(p.x + wob));
  float lick = n(vec2(p.x * 5. + vSeed * 3., y * 6. - t * 1.6));
  float k = body * (1. - smoothstep(.15, 1., y)) * smoothstep(.0, .08, y) * smoothstep(.25, .8, lick + (1. - y) * .45);
  // Sacred fire is gold: a pale heart low down, gold, then a deep honey at its tips. Never the King's orange.
  vec3 c = mix(vec3(.95, .55, .16), vec3(1.25, .9, .42), smoothstep(.3, .9, k * (1. - y * .6)));
  c = mix(c, vec3(1.5, 1.3, .9), smoothstep(.8, 1., k) * (1. - y));
  // Bright enough to read against pale ground in daylight: it covers what is behind it, then adds its light.
  gl_FragColor = vec4(c * k * (1.15 * uNightGlow), k * .8) * smoothstep(.43, .63, length(vGap));
}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  mesh.name = 'toys-flames';
  return { mesh, at, geometry, material };
}

// ---------------------------------------------------------------- grass with its memory

/** The memory of the grass: one texture over the place. r cut, g burnt, b wet, a burning. */
function makeMemory(bounds) {
  const size = 128, data = new Uint8Array(size * size * 4);
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const scale = [(bounds.x1 - bounds.x0) / size, (bounds.z1 - bounds.z0) / size];
  const paint = (x, z, r, channel, value) => {
    const cx = (x - bounds.x0) / scale[0], cz = (z - bounds.z0) / scale[1], rr = r / scale[0];
    for (let j = Math.max(0, Math.floor(cz - rr)); j <= Math.min(size - 1, Math.ceil(cz + rr)); j++) {
      for (let i = Math.max(0, Math.floor(cx - rr)); i <= Math.min(size - 1, Math.ceil(cx + rr)); i++) {
        const d = Math.hypot(i - cx, j - cz) / rr;
        if (d > 1) continue;
        const k = (j * size + i) * 4 + channel;
        data[k] = Math.max(data[k], Math.round(value * (1 - d * d) * 255));
      }
    }
    texture.needsUpdate = true;
  };
  return { texture, data, size, paint, bounds, clear(channel) { for (let k = channel; k < data.length; k += 4) data[k] = 0; texture.needsUpdate = true; } };
}

function makeGrass(fields, memory, phone, ground) {
  const blade = new THREE.BufferGeometry();
  // One tuft: three bent blades, crossed.
  const pos = [], tip = [];
  for (let b = 0; b < 3; b++) {
    const a = b * 2.1, w = .045, h = .5 + b * .14, cx = Math.cos(a), cz = Math.sin(a);
    const lean = .18 * (b - 1);
    pos.push(-w * cx, 0, -w * cz, w * cx, 0, w * cz, lean * cz, h, -lean * cx);
    tip.push(0, 0, 1);
  }
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  blade.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1));
  const spots = [], dries = [];
  const density = phone ? 8 : 16;
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const f of fields) {
    const n = Math.round((f.x1 - f.x0) * (f.z1 - f.z0) * density);
    for (let i = 0; i < n; i++) {
      const x = f.x0 + random() * (f.x1 - f.x0), z = f.z0 + random() * (f.z1 - f.z0);
      const y = ground(x, z);
      // A field marked `dry` (the forest's) is pale gold: what burns there looks it.
      if (y !== null) { spots.push(x, y, z, random() * 6.28); dries.push(f.dry ? 1 : 0); }
    }
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', blade.attributes.position);
  geometry.setAttribute('aTip', blade.attributes.aTip);
  const all = new Float32Array(spots), shown = new THREE.InstancedBufferAttribute(new Float32Array(spots), 4);
  const allDry = new Float32Array(dries), dry = new THREE.InstancedBufferAttribute(new Float32Array(dries), 1);
  geometry.setAttribute('aSpot', shown);
  geometry.setAttribute('aDry', dry);
  geometry.instanceCount = spots.length / 4;
  // Tufts a hand high are drawn only within NEAR metres of the eye: farther they are a pixel, and the ground's own
  // green carries the field. The list is written again when the eye has moved MOVE metres.
  const NEAR = 45, MOVE = 6, seen = new THREE.Vector3(Infinity, 0, 0);
  const near = eye => {
    if (!eye || eye.distanceTo(seen) < MOVE) return;
    seen.copy(eye);
    const out = shown.array;
    let n = 0;
    for (let k = 0; k < all.length; k += 4) {
      if (Math.hypot(all[k] - eye.x, all[k + 1] - eye.y, all[k + 2] - eye.z) >= NEAR) continue;
      out[n * 4] = all[k]; out[n * 4 + 1] = all[k + 1]; out[n * 4 + 2] = all[k + 2]; out[n * 4 + 3] = all[k + 3];
      dry.array[n] = allDry[k / 4];
      n++;
    }
    geometry.instanceCount = n;
    shown.clearUpdateRanges();
    shown.needsUpdate = true;
    dry.clearUpdateRanges();
    dry.needsUpdate = true;
  };
  const { bounds } = memory;
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uMemory: { value: memory.texture }, uTime: { value: 0 }, uBounds: { value: new THREE.Vector4(bounds.x0, bounds.z0, bounds.x1 - bounds.x0, bounds.z1 - bounds.z0) },
      uSun: { value: new THREE.Vector3(.5, .8, .3).normalize() } },
    vertexShader: /* glsl */`
attribute float aTip; attribute vec4 aSpot; attribute float aDry; uniform sampler2D uMemory; uniform float uTime; uniform vec4 uBounds;
varying float vTip; varying vec4 vMem; varying float vShade; varying float vDry;
void main() {
  vec2 uv = (aSpot.xz - uBounds.xy) / uBounds.zw;
  vec4 m = texture2D(uMemory, uv); vMem = m;
  float c = cos(aSpot.w), s = sin(aSpot.w);
  vec3 p = vec3(position.x * c - position.z * s, position.y, position.x * s + position.z * c);
  // Cut grass is short, burnt grass is a black stub, wet grass leans.
  // Each blade burns whole or not at all: the front is ragged, not a smear.
  float burnt = step(fract(aSpot.w * 13.13) * .9 + .05, m.g);
  vMem.g = burnt;
  float tall = mix(1., .28, m.r) * mix(1., .2, burnt);
  p.y *= tall * (.8 + .4 * fract(aSpot.w * 3.7));
  float sway = sin(uTime * 1.7 + aSpot.x * .4 + aSpot.z * .3) * .12 + sin(uTime * 3.1 + aSpot.x) * .04;
  p.x += sway * aTip * tall * (1. - m.b * .6) + m.a * sin(uTime * 14. + aSpot.z * 3.) * .05 * aTip;
  vTip = aTip; vShade = .8 + .4 * fract(aSpot.w * 7.1); vDry = aDry;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + aSpot.xyz, 1.);
}`,
    fragmentShader: /* glsl */`
varying float vTip; varying vec4 vMem; varying float vShade; varying float vDry;
void main() {
  vec3 base = vec3(${GRASS.join(', ')}) * vShade * mix(.45, 1.15, vTip) + vec3(.1, .09, .02) * vTip * vShade;
  base = mix(base, vec3(.78, .6, .28) * vShade * mix(.55, 1.2, vTip), vDry);
  base = mix(base, base * vec3(.62, .72, .85), vMem.b);
  base = mix(base, vec3(.05, .045, .04), vMem.g);
  vec3 c = mix(base, vec3(.12, .08, .05), vMem.a * .7) + vec3(1.4, .8, .25) * vMem.a * vTip * vTip * .7;
  gl_FragColor = vec4(c, 1.);
}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.name = 'toys-grass';
  return { mesh, material, geometry, near };
}

// ---------------------------------------------------------------- debris: one pool of chunks

const DEBRIS = 256;
/** A pool of chunks that fly, fall, bounce and lie (or fade at `life`): the toys' and the Watcher's broken stone. */
export function makeDebris(material, size = DEBRIS, geometry = new THREE.DodecahedronGeometry(.5, 0)) {
  const mesh = new THREE.InstancedMesh(geometry, material, size);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3).setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.name = 'toys-debris';
  const all = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), color = new THREE.Color();
  return {
    mesh,
    add(x, y, z, o) {
      if (all.length >= size) all.shift();
      const p = { x, y, z, vx: 0, vy: 0, vz: 0, rx: rand(6), ry: rand(6), rz: rand(6), sx: rand(-8, 8), sy: rand(-8, 8), size: [.12, .12, .12], life: 2.4, t: 0, color: WOOD, floor: y - 5, ...o };
      all.push(p);
      return p;
    },
    reset() { all.length = 0; mesh.count = 0; },
    update(dt, ground) {
      let i = 0, moved = all.length !== mesh.count;
      for (const p of all) {
        p.t += dt;
        if (p.t >= p.life) continue;
        all[i] = p;
        p.vy -= 18 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const floor = ground(p.x, p.z) ?? p.floor;
        if (p.y < floor + p.size[1] * .4) {
          p.y = floor + p.size[1] * .4;
          if (p.vy < -1.5) { p.vy *= -.32; p.vx *= .5; p.vz *= .5; p.sx *= .5; p.sy *= .5; } else { p.vx *= .8; p.vz *= .8; p.vy = 0; p.sx *= .8; p.sy *= .8; }
        }
        p.rx += p.sx * dt; p.rz += p.sy * dt;
        const fade = Math.min(1, (p.life - p.t) * 2.5);
        // A chunk that lies still and does not fade needs no new upload (the Watcher's stones lie for minutes).
        const still = p.vy === 0 && Math.abs(p.vx) + Math.abs(p.vz) + Math.abs(p.sx) + Math.abs(p.sy) < .02 && fade >= 1;
        if (still && p.rested && p.slot === i) { i++; continue; }
        p.rested = still;
        p.slot = i;
        moved = true;
        q.setFromEuler(e.set(p.rx, p.ry, p.rz));
        m.compose(v.set(p.x, p.y, p.z), q, s.set(p.size[0] * fade, p.size[1] * fade, p.size[2] * fade));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, color.setRGB(...p.color));
        i++;
      }
      all.length = i;
      mesh.count = i;
      if (i && moved) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    }
  };
}

// ---------------------------------------------------------------- a blast: a rolling ball of fire, a scorched ring

const NOISE3 = /* glsl */`
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;

/** Balls of fire, one for each blast, each its own: gold at first, rolling up and over into dark smoke. */
function makeFireballs(count) {
  const geometry = new THREE.IcosahedronGeometry(1, 3);
  const age = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aAge', age);
  const material = new THREE.ShaderMaterial({
    ...glowing, uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`
attribute vec2 aAge; uniform float uTime; varying float vAge; varying vec3 vN; varying vec3 vP; varying float vRoll;
${NOISE3}
void main() {
  vAge = aAge.x;
  vec3 p = position;
  // The surface boils: lumps that roll up and outward as it grows.
  float roll = n3(p * 2.2 + vec3(0., -uTime * 2.6 - aAge.y, 0.)) * .55 + n3(p * 4.7 + aAge.y) * .25;
  vRoll = roll;
  p *= .75 + roll * .55;
  vec4 world = instanceMatrix * vec4(p, 1.);
  vP = world.xyz; vN = normalize(mat3(instanceMatrix) * position);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * world;
}`,
    fragmentShader: /* glsl */`
varying float vAge; varying vec3 vN; varying vec3 vP; varying float vRoll;
void main() {
  vec3 v = normalize(cameraPosition - vP);
  float rim = 1. - abs(dot(normalize(vN), v));
  // Gold and white at its heart while young, then gold at the core only, then smoke from the outside in.
  float hot = (1. - smoothstep(.0, .35, vAge)) * (1. - rim * .7) * (.5 + .7 * vRoll);
  vec3 fire = mix(vec3(.85, .4, .1), vec3(1.25, .95, .5), smoothstep(.4, 1., hot));
  vec3 smoke = vec3(.09, .08, .07) * (.7 + .6 * vRoll);
  // Smoke eats the ball from its rim inward, lump by lump.
  float burnt = smoothstep(.05, .4, vAge * 1.3 + rim * .35 - vRoll * .3);
  vec3 c = mix(fire * (.9 + hot * .6), smoke, burnt);
  float a = (1. - smoothstep(.5, 1., vAge)) * (.9 - rim * .4) * mix(1., .8, burnt);
  gl_FragColor = vec4(c * a, a);
}`
  });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  mesh.name = 'toys-fireballs';
  const all = [], m = new THREE.Matrix4();
  return {
    mesh,
    add(x, y, z, r) { if (all.length >= count) all.shift(); all.push({ x, y, z, r, t: 0, seed: rand(9) }); },
    reset() { all.length = 0; mesh.count = 0; },
    update(dt, time) {
      material.uniforms.uTime.value = time;
      let i = 0;
      for (const b of all) {
        b.t += dt;
        const u = b.t / 1.5;
        if (u >= 1) continue;
        all[i] = b;
        // Swells fast, then rises and thins as smoke.
        const size = b.r * (.16 + .3 * (1 - Math.exp(-b.t * 8))) * (1 + u * .5);
        m.makeScale(size, size * (1 - u * .15), size).setPosition(b.x, b.y + size * .5 + u * u * 2.5, b.z);
        mesh.setMatrixAt(i, m);
        age.setXY(i, u, b.seed);
        i++;
      }
      all.length = i;
      mesh.count = i;
      if (i) { mesh.instanceMatrix.needsUpdate = true; age.needsUpdate = true; }
    }
  };
}

/** Rings of scorched ground where things burst, fading in half a minute. */
function makeScorch(count) {
  const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const life = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aLife', life);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    vertexShader: /* glsl */`
attribute vec2 aLife; varying vec2 vP; varying vec2 vLife;
void main() { vP = position.xz; vLife = aLife; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */`
varying vec2 vP; varying vec2 vLife;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float r = length(vP) + (n(vP * 3. + vLife.y) - .5) * .35;
  // Dark in the middle, darker still in a ragged ring, with embers dying in it for a few seconds.
  float a = (1. - smoothstep(.75, 1., r)) * (.55 + .35 * smoothstep(.35, .8, r)) * (1. - vLife.x);
  float ember = smoothstep(.82, .95, n(vP * 9. + vLife.y)) * (1. - smoothstep(.0, .15, vLife.x)) * step(r, .9);
  gl_FragColor = vec4(vec3(.04, .035, .03) + vec3(1.6, .8, .2) * ember, a);
}`
  });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.name = 'toys-scorch';
  const all = [], m = new THREE.Matrix4();
  return {
    mesh,
    add(x, y, z, r) { if (all.length >= count) all.shift(); all.push({ x, y: y + .03, z, r, t: 0, seed: rand(9) }); },
    reset() { all.length = 0; mesh.count = 0; },
    update(dt) {
      let i = 0;
      for (const b of all) {
        b.t += dt;
        if (b.t >= 30) continue;
        all[i] = b;
        m.makeScale(b.r, 1, b.r).setPosition(b.x, b.y, b.z);
        mesh.setMatrixAt(i, m);
        life.setXY(i, b.t / 30, b.seed);
        i++;
      }
      all.length = i;
      mesh.count = i;
      if (i) { mesh.instanceMatrix.needsUpdate = true; life.needsUpdate = true; }
    }
  };
}

// ---------------------------------------------------------------- the black smoke

function makeSmoke(thing, shared) {
  // Sheets crossed inside the bank, so its body reads from every side; a box's own faces would sit on its soft edge.
  const h = thing.h ?? 4, sheets = [];
  for (const f of [.2, .4, .6, .8]) {
    sheets.push(new THREE.PlaneGeometry(thing.w, h).translate(thing.x, thing.y + h / 2, thing.z - thing.d / 2 + thing.d * f));
    sheets.push(new THREE.PlaneGeometry(thing.d, h).rotateY(Math.PI / 2).translate(thing.x - thing.w / 2 + thing.w * f, thing.y + h / 2, thing.z));
  }
  const geometry = mergeGeometries(sheets);
  for (const g of sheets) g.dispose();
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: shared.uTime, uLeft: { value: 1 }, uBox: { value: new THREE.Vector4(thing.x, thing.z, thing.w / 2, thing.d / 2) } },
    vertexShader: 'varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
    fragmentShader: /* glsl */`
varying vec3 vAt; uniform float uTime; uniform float uLeft; uniform vec4 uBox;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = vec2(vAt.x + vAt.z, vAt.y) * .6 + vec2(uTime * .08, -uTime * .22);
  float s = n(p) * .55 + n(p * 2.2 + 3.) * .3 + n(p * 5. - 1.) * .15;
  // Cold violet with pale ash: the sickness. It thins upward and pulls back from fire.
  // Soft at its sides as well as its top: a bank of smoke, never a box.
  vec2 edge = uBox.zw - abs(vAt.xz - uBox.xy);
  float a = smoothstep(.0, .5, min(edge.x, edge.y) + (s - .5) * .8) * (.55 + .45 * smoothstep(.2, .65, s)) * (1. - smoothstep(${(thing.y + 1.5).toFixed(1)}, ${(thing.y + 4).toFixed(1)}, vAt.y + (s - .5) * 1.6)) * uLeft;
  vec3 c = mix(vec3(.07, .05, .1), vec3(.42, .28, .62), smoothstep(.45, .9, s)) + vec3(.55, .52, .58) * smoothstep(.82, .98, s) * .4;
  gl_FragColor = vec4(c * a, a * .97);
}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 5;
  mesh.name = `toys-smoke-${thing.id}`;
  return { mesh, material, thing };
}

// ---------------------------------------------------------------- the whole picture

/**
 * The world's things of a level, for a stage to add: `group` to its scene, `update(run, frame)` each frame,
 * `event(e, run)` for each event, `reset(run)` when a run starts. `kit` is the view's kit; `ground(x, z)` the stage's.
 */
/**
 * Which parts' things are drawn, in `shown` (kept from frame to frame): the part the hero is in, and every part whose
 * box lies within NEAR m of him; one shown stays until he is SLACK m farther (nothing blinks on a border). A part with a
 * thing in motion within NEAR m of him (a thrown barrel, a rolling log) is shown whatever. No hero: all of them.
 */
export const NEAR_PARTS = { near: 60, slack: 10 };
export function nearParts(hero, here, boxes, shown, moving = []) {
  for (const [name, box] of boxes) {
    if (!hero || !box || name === here) { shown.add(name); continue; }
    const d = Math.hypot(Math.max(box.x0 - hero.x, 0, hero.x - box.x1), Math.max(box.z0 - hero.z, 0, hero.z - box.z1));
    const busy = moving.some(m => m.part === name && Math.hypot(m.x - hero.x, m.z - hero.z) < NEAR_PARTS.near);
    if (busy || d <= NEAR_PARTS.near) shown.add(name);
    else if (d > NEAR_PARTS.near + NEAR_PARTS.slack) shown.delete(name);
  }
  return shown;
}

export function makeToys(kit, level, ground) {
  const index = indexOf(level);
  const group = new THREE.Group();
  group.name = 'toys';
  if (!index) return { group, update() {}, event() {}, reset() {}, dispose() {} };
  const { effects, rig, shared, toon } = kit;
  const things = index.things, slots = new Map(things.map((t, i) => [t.id, i]));
  const byId = index.byId;

  // The state texture: three rows of every slot. Row 0: foot x, y, z, shown. Row 1: tilt, its direction, heat, glow.
  // Row 2: yaw, height scale, sink.
  const state = new Float32Array(SLOTS * ROWS * 4);
  const texture = new THREE.DataTexture(state, SLOTS, ROWS, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  const set = (slot, row, a, b, c, d) => state.set([a, b, c, d], (row * SLOTS + slot) * 4);
  set(STATIC, 0, 0, 0, 0, 1); set(STATIC, 2, 0, 1, 0, 0);

  // One geometry for every thing (one draw), its pieces in the order of the level's parts: its pieces carry their slot
  // and the height they turn about. Only the parts the hero is in or near are drawn, and cast shadows (the draw's
  // range covers them; isle-wood measured the forest's toys costing the meadow 17,000 triangles twice over on the
  // phone). See `nearParts`.
  const partOf = new Map(), parts = Object.entries(level.toys ?? {});
  for (const [name, part] of parts) for (const t of part.things) partOf.set(t.id, name);
  const order = parts.map(([name]) => name), pieces = [], partPieces = new Map(order.map(name => [name, []]));
  for (const thing of [...things].sort((p, q) => order.indexOf(partOf.get(p.id)) - order.indexOf(partOf.get(q.id)))) {
    const slot = slots.get(thing.id), pivot = thing.kind === 'barrel' ? .46 : thing.kind === 'seesaw' ? .5 : 0;
    const mine = partPieces.get(partOf.get(thing.id)) ?? [];
    for (const g of [...shapeOf(thing).map(g => [g, slot, pivot, g.userData.centre ?? 0]), ...fixedOf(thing, byId).map(g => [g, STATIC, 0, 0])]) {
      const [geo, at, turn, centre] = g, n = geo.attributes.position.count;
      geo.setAttribute('aSlot', new THREE.Float32BufferAttribute(new Array(n).fill(at), 1));
      geo.setAttribute('aPivot', new THREE.Float32BufferAttribute(new Array(n).fill(turn), 1));
      geo.setAttribute('aCentre', new THREE.Float32BufferAttribute(new Array(n).fill(centre), 1));
      pieces.push(geo);
      mine.push(geo);
    }
  }
  // Each part's span of the merged draw (in indices if the pieces have them, else in vertices), in the parts' order.
  const indexed = pieces.length > 0 && !!pieces[0].index, spans = [];
  { let start = 0; for (const name of order) { const count = partPieces.get(name).reduce((n, g) => n + (indexed ? g.index.count : g.attributes.position.count), 0); spans.push({ name, start, count }); start += count; } }
  // A level without things still gets an empty mesh, so its picture is built the same way.
  const geometry = pieces.length ? mergeGeometries(pieces) : new THREE.BufferGeometry();
  for (const g of pieces) g.dispose();
  const uniforms = { uToys: { value: texture }, uSee: { value: new THREE.Vector4() } };
  uniforms.uThorn = shared.uSee;
  const material = toon({ key: 'toys', head: 'uniform vec4 uThorn; varying vec3 vTint; varying float vPart; varying float vHeat; varying float vGlow; varying vec3 vLocal;\n',
    vertexHead: THINGS_HEAD, normal: THINGS_NORMAL, vertex: THINGS_VERTEX, albedo: THINGS_ALBEDO, uniforms, see: true });
  if (things.some(hallBell)) material.userData.sightCut = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.customDepthMaterial = depth({ key: 'toys', vertexHead: 'vec3 vTint; float vPart; float vHeat; float vGlow; vec3 vLocal;\n' + THINGS_HEAD, vertex: THINGS_SHADOW, uniforms });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.name = 'toys-things';
  // Every toy is drawn in its own local place and moved by its slot in the shader: they overlap at the origin, so a
  // simplifier would weld and drop whole toys. Its shadow stays its own.
  mesh.userData.noShadowTwin = true;
  group.add(mesh);
  const boxes = new Map(parts.map(([name, part]) => [name, part.bounds ?? null]));
  const shownParts = new Set(order);
  /** Draws only the span from the first to the last part shown (one draw; a part between two shown ones comes along). */
  const showParts = run => {
    const moving = [];
    for (const thing of things) { const a = before.get(thing.id), b = after.get(thing.id); if (a && b && (a.x !== b.x || a.z !== b.z || a.y !== b.y)) moving.push({ x: b.x, z: b.z, part: partOf.get(thing.id) }); }
    nearParts(run?.hero ?? null, run?.part ?? null, boxes, shownParts, moving);
    const on = spans.filter(sp => shownParts.has(sp.name) && sp.count);
    if (!on.length) { geometry.setDrawRange(0, 0); mesh.visible = false; return; }
    mesh.visible = true;
    const first = on[0].start, last = on.at(-1).start + on.at(-1).count;
    geometry.setDrawRange(first, last - first);
  };

  const flames = makeFlames(128);
  const fields = Object.values(level.toys).flatMap(part => part.fields ?? []);
  const bounds = Object.values(level.toys)[0]?.bounds ?? { x0: -40, x1: 40, z0: -40, z1: 40 };
  const memory = makeMemory(bounds);
  const grass = makeGrass(fields, memory, kit.phone, (x, z) => ground(x, z));
  const fireballs = makeFireballs(8), scorch = makeScorch(12);
  const debris = makeDebris(toon({ key: 'toys-debris', albedo: 'diffuseColor.rgb *= .9 + .2 * vnoise(vAt.xz * 9.);' }));
  const smokes = things.filter(t => t.kind === 'smoke').map(t => makeSmoke(t, shared));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.28, 12, 8), toon({ key: 'toys-ball', albedo: 'diffuseColor.rgb = vec3(.12);' }));
  ball.visible = false;
  ball.castShadow = true;
  const balls = [ball];
  group.add(flames.mesh, grass.mesh, debris.mesh, ball, fireballs.mesh, scorch.mesh, ...smokes.map(s => s.mesh));

  // What each slot showed at the last two ticks, to draw between them.
  const before = new Map(), after = new Map();
  let seenTick = -1, wasWorld = null;
  const bounces = new Map();  // a felled thing's bounce: id -> seconds since it hit
  const spin = new Map();     // rolled distance of each barrel, for its turn
  const tremble = new Map();  // a thing that took a hit shakes a moment: slot -> seconds left
  const lean = new Map();     // the seesaw's tilt, eased
  let lastRun = null;

  /** Where a thing stands and how it turns at this tick, from the rules' state. */
  function pose(run, thing) {
    const w = run.world, st = w?.toys[thing.id], t = run.tuning.toys, kind = KINDS[thing.kind];
    const at = placeOf(run, thing);
    const p = { x: at.x, y: at.y, z: at.z, shown: 1, tilt: 0, dir: 0, heat: 0, glow: 0, yaw: 0, scale: 1, sink: 0, swell: 0 };
    if (!w) return p;
    if (thing.present && !thing.present(run) || w.broken.includes(thing.id) || st?.broken) { p.shown = 0; return p; }
    if (thing.kind === 'load' && st?.y !== undefined) p.y = st.y;
    // The woodcutter's bundle sways on its rope while it hangs, a little more as the hunt's dark stills the wind.
    else if (thing.kind === 'load' && HUNT_YARD(thing)) {
      const t = run.tick / 60, amp = .05 + (run.hunt ? .12 * Math.exp(-(run.hunt.tick ?? 0) / 360) : 0);
      p.x += Math.sin(t * 1.25) * amp * 2; p.z += Math.sin(t * .9 + 1) * amp * .8; p.yaw = Math.sin(t * .6) * .1;
    }
    if (thing.id in w.fallen) {
      const d = w.fallen[thing.id], spec = t[kind.falls];
      p.tilt = Math.PI / 2; p.dir = d * Math.PI / 8;
      if (w.charred.includes(thing.id)) p.heat = 2;
      // A felled forest tree's leaves go dry gold (glow, unused by trees, carries it to the shader).
      if (thing.kind === 'tree' && FOREST(thing)) p.glow = 1;
      // A felled thing lies on its side; across the road it crumbled into a low heap.
      p.sink = -kind.r * .15;
      if (spec.rubble !== undefined && runRubble(thing, d)) { p.scale = .45; p.sink = -.25; }
      return p;
    }
    if (st?.fall) {
      const spec = t[kind.falls], age = run.tick - st.fall.at;
      p.dir = st.fall.dir * Math.PI / 8;
      if (age < spec.warn) {
        // It leans and groans before it goes: a slow creak toward where it will fall, shivering.
        // It gives in jerks, each creak a little further, and shivers between them.
        const u = age / spec.warn, step = Math.floor(u * 4) / 4, jerk = Math.min(1, (u * 4 - Math.floor(u * 4)) * 5);
        p.tilt = .13 * (step + jerk * .25) ** 1.4 + Math.sin(age * 1.7) * .01 * u;
      } else {
        // Then it rushes: slow at first, faster and faster to the ground.
        const u = Math.min(1, (age - spec.warn) / spec.ticks);
        p.tilt = .13 + (Math.PI / 2 - .13) * u * u * u;
      }
    }
    if ((st?.burn ?? 0) > run.tick) p.heat = thing.kind === 'tree' ? (run.tick - st.lit) / (st.burn - st.lit) : Math.min(1, (run.tick - st.lit) / 60 + .2);
    if (thing.kind === 'tree' && w.charred.includes(thing.id) && !((st?.burn ?? 0) > run.tick)) p.heat = 2;
    if (thing.kind === 'crystal' || thing.kind === 'cluster' || thing.kind === 'prism') {
      p.glow = (st?.glow ?? 0) > run.tick ? Math.min(1, (st.glow - run.tick) / 120) : 0;
      // Rung, a crystal of the cave flares for 4 s and fades (isle-cave).
      if ((st?.chime ?? 0) > run.tick) p.glow = Math.max(p.glow, Math.min(1, (st.chime - run.tick) / 90));
      // The cave's two states: before its fire its crystals lie dim and dull; lit, they all sing softly.
      if (thing.kind === 'cluster' && run.lit?.includes('cave')) p.glow = Math.max(p.glow, .3 + .2 * Math.sin(run.tick * .045 + thing.id * 1.7));
      p.heat = (st?.warm ?? 0) > run.tick ? 1 : 0;
    }
    if (thing.kind === 'gourd' && st?.fuse) {
      const left = st.fuse.at - run.tick;
      const u = Math.max(0, 1 - left / 40);
      // It swells as its fuse burns down, pulsing faster, its seams brighter: then it bursts.
      p.glow = u * (.75 + .25 * Math.sin(run.tick * (.4 + u * 1.4)));
      p.swell = .2 * u * u + .025 * Math.sin(run.tick * (.5 + u * 1.6)) * (.3 + u);
    }
    if (thing.kind === 'stone' && (st?.worn ?? 0) > 0) p.glow = .5;
    if (thing.kind === 'barrel') {
      const moving = st?.roll;
      if (st?.x !== undefined) {
        const r = moving ?? { vx: 0, vz: 1 };
        p.yaw = Math.atan2(r.vx, r.vz) + Math.PI / 2;
        p.dir = Math.atan2(r.vz, r.vx);
      }
    }
    return p;
  }
  const rubbleCache = new Map();
  function runRubble(thing, d) {
    const k = thing.id * 16 + d;
    if (!rubbleCache.has(k)) {
      const spec = lastRun.tuning.toys[KINDS[thing.kind].falls];
      const { fx, fz } = dirOf(d);
      const band = { x: thing.x, z: thing.z, fx, fz, length: spec.length, width: spec.width };
      rubbleCache.set(k, roadCross(band));
    }
    return rubbleCache.get(k);
  }
  function roadCross(band) {
    for (const road of index.roads) for (const line of road.lines) for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], length = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s <= length; s += .5) {
        const x = ax + (bx - ax) * s / length, z = az + (bz - az) * s / length;
        const dx = x - band.x, dz = z - band.z, along = dx * band.fx + dz * band.fz, across = Math.abs(dx * band.fz - dz * band.fx);
        if (Math.hypot(along - Math.max(0, Math.min(band.length, along)), Math.max(0, across - band.width / 2)) <= road.width / 2) return true;
      }
    }
    return false;
  }

  function snapshot(run) {
    const out = new Map();
    for (const thing of things) out.set(thing.id, pose(run, thing));
    return out;
  }

  // ---------------------------------------------------------------- reading the rules' events

  const thingAt = id => byId.get(id);
  const near = (run, e) => e.x === undefined ? 1 : Math.max(0, 1 - Math.hypot(e.x - run.hero.x, e.z - run.hero.z) / 22);
  const chips = (x, y, z, n, color, speed = 4, size = .14, spread = .5) => {
    for (let i = 0; i < n; i++) {
      const a = rand(6.283), s = rand(.4, 1) * speed;
      debris.add(x + Math.cos(a) * spread * rand(), y + rand(.1, 1) * spread * 1.4, z + Math.sin(a) * spread * rand(), {
        vx: Math.cos(a) * s, vy: rand(2, 6), vz: Math.sin(a) * s, size: [size * rand(.6, 1.4), size * rand(.4, 1), size * rand(1, 2.6)],
        color: color.map(c => c * rand(.8, 1.15)), life: rand(2.6, 4), floor: y - 2
      });
    }
  };
  const splinters = (x, y, z, n, speed = 5) => chips(x, y, z, n, Math.random() < .5 ? WOOD : WOOD_PALE, speed, .09, .5);
  function breakLook(e, run) {
    const thing = thingAt(e.id), y = e.y ?? ground(e.x, e.z) ?? run.hero.y, kind = thing?.kind;
    switch (kind) {
      case 'crate': case 'fence': case 'barrel':
        if (e.how === 'fire') { burst(14, a => effects.bits.add('crumb', e.x + Math.cos(a) * .4, y + rand(.1, .9), e.z + Math.sin(a) * .4, { vx: Math.cos(a) * .4, vy: rand(.8, 2), vz: Math.sin(a) * .4, size: rand(.06, .14), life: rand(1, 2), color: [.12, .1, .09], fall: -.3, drag: 1.4 })); break; }
        splinters(e.x, y + .2, e.z, 16, 5.5); chips(e.x, y + .2, e.z, 6, WOOD_DARK, 4, .2);
        effects.dust(e.x, y, e.z, 10, 2.2, .7);
        rig.shake(.25 * near(run, e));
        break;
      case 'loaf':
        chips(e.x, y + .15, e.z, 9, CRUST, 2.6, .07, .25); chips(e.x, y + .15, e.z, 7, CRUMB, 2.2, .05, .2);
        break;
      case 'pot':
        chips(e.x, y + .3, e.z, 11, CLAY, 4.2, .11, .3);
        effects.dust(e.x, y, e.z, 7, 1.6, .5, [.62, .5, .42]);
        rig.shake(.12 * near(run, e));
        break;
      case 'wallstone':
      case 'stone':
        chips(e.x, y + .5, e.z, 16, STONE, 5, .24, .7); chips(e.x, y + .5, e.z, 8, PALE_STONE, 7, .12, .5);
        effects.sparks(e.x, y + .9, e.z, 10, GOLD, 4);
        effects.dust(e.x, y, e.z, 18, 3.4, 1);
        rig.shake(.6 * near(run, e)); rig.kick(.5);
        break;
      case 'cluster':
      case 'dull':
      case 'crystal':
        chips(e.x, y + .6, e.z, 14, CRYSTAL, 6, .12, .4);
        effects.bits.add('star', e.x, y + 1, e.z, { size: 2.6, life: .35, color: [1.2, 1.4, 1.8] });
        effects.sparks(e.x, y + .9, e.z, 18, [.9, 1.2, 1.7], 5.5);
        rig.shake(.3 * near(run, e));
        break;
      case 'bush':
        burst(16, a => effects.bits.add('leaf', e.x + Math.cos(a) * .4, y + rand(.3, 1.1), e.z + Math.sin(a) * .4, { vx: Math.cos(a) * rand(1, 3), vy: rand(1.5, 4), vz: Math.sin(a) * rand(1, 3), size: rand(.12, .26), long: .6, life: rand(.8, 1.6), color: LEAF, fall: 6, drag: 1.6, spin: rand(-9, 9), flip: rand(4, 12), floor: y + .04 }));
        break;
      case 'rope':
        burst(8, a => effects.bits.add('crumb', e.x, y + 1.2, e.z, { vx: Math.cos(a) * 1.2, vy: rand(.5, 2), vz: Math.sin(a) * 1.2, size: rand(.04, .08), long: 3, life: rand(.6, 1.2), color: ROPE, fall: 8, drag: 1, floor: y }));
        break;
      case 'smoke':
        burst(26, a => effects.bits.add('dust', e.x + Math.cos(a) * 1.5, y + rand(.5, 3), e.z + Math.sin(a) * 1.5, { vx: Math.cos(a) * 1.2, vy: rand(.5, 1.6), vz: Math.sin(a) * 1.2, size: rand(.5, 1.1), grow: 1.4, life: rand(1, 1.8), color: [.35, .24, .5], alpha: .55, drag: 1.2 }));
        break;
      case 'gourd':
        chips(e.x, y + .4, e.z, 12, GOURD, 7, .14, .4);
        break;
    }
  }

  function event(e, run) {
    lastRun = run;
    const thing = e.id !== undefined ? thingAt(e.id) : null, y = e.x === undefined ? 0 : ground(e.x, e.z) ?? run.hero.y;
    switch (e.type) {
      case 'break': breakLook(e, run); break;
      case 'wear': {
        const slot = slots.get(e.id);
        tremble.set(slot, .28);
        if (thing.kind === 'tree') burst(8, a => effects.bits.add('leaf', e.x + Math.cos(a) * 1.4, y + rand(4.5, 7.5), e.z + Math.sin(a) * 1.4, { vx: Math.cos(a) * .6, vy: rand(-.5, .5), vz: Math.sin(a) * .6, size: rand(.12, .24), long: .5, life: rand(1.6, 2.6), color: LEAF, fall: 1.4, drag: 2, spin: rand(-6, 6), flip: rand(3, 8), floor: y + .04 }));
        if (['tree', 'barrel', 'fence', 'crate'].includes(thing.kind)) splinters(e.x, y + .9, e.z, 4, 3);
        if (thing.kind === 'column') { chips(e.x, y + 1.2, e.z, 7, PALE_STONE, 4, .16); effects.dust(e.x, y + .6, e.z, 8, 1.8, .7); rig.shake(.35 * near(run, e)); }
        break;
      }
      case 'spark':
        effects.sparks(e.x, y + .9, e.z, 12, [1.6, 1.4, 1.1], 4.5);
        rig.shake(.12);
        break;
      case 'ring': case 'glow':
        effects.bits.add('star', e.x, y + 1.1, e.z, { size: e.type === 'glow' ? 2.2 : 1.1, life: .5, color: [.8, 1.1, 1.6] });
        break;
      case 'topple':
        // The groan of wood or stone about to go: dust at its foot, leaves shaken loose.
        effects.dust(e.x, y, e.z, 8, 1.6, .6);
        if (thing?.kind === 'tree') burst(12, a => effects.bits.add('leaf', e.x + Math.cos(a) * 1.6, y + rand(5, 8), e.z + Math.sin(a) * 1.6, { vx: Math.cos(a) * .5, vy: rand(-.3, .4), vz: Math.sin(a) * .5, size: rand(.12, .24), long: .5, life: rand(2, 3), color: LEAF, fall: 1.2, drag: 2, spin: rand(-6, 6), flip: rand(3, 8), floor: y + .04 }));
        rig.shake(.15 * near(run, e));
        break;
      case 'thud': {
        const power = e.power ?? .7, nearby = near(run, e);
        rig.shake(Math.min(1, power * 1.2) * (.4 + .6 * nearby));
        rig.kick(power * nearby);
        const t = thingAt(e.id);
        if (t && e.dir !== undefined) {
          const { fx, fz } = dirOf(e.dir), spec = run.tuning.toys[KINDS[t.kind].falls];
          bounces.set(t.id, 0);
          // Dust rolls out from under it on both sides, low, as from a thing that hit flat.
          for (let s = .4; s < spec.length; s += .45) {
            const x = t.x + fx * s, z = t.z + fz * s, gy = ground(x, z) ?? y;
            for (const side of [-1, 1]) {
              const out = rand(2, 4.5);
              effects.bits.add('dust', x - fz * side * .5, gy + .15, z + fx * side * .5, { vx: -fz * side * out + fx * rand(-.5, 1), vy: rand(.1, .6), vz: fx * side * out + fz * rand(-.5, 1), size: rand(.45, .8), grow: 1.6, life: rand(1.1, 1.9), color: [.62, .58, .53], alpha: .75, drag: 2.2 });
            }
          }
          if (t.kind === 'tree') {
            const x = t.x + fx * spec.length * .8, z = t.z + fz * spec.length * .8;
            burst(24, a => effects.bits.add('leaf', x + Math.cos(a) * 1.5, y + rand(.4, 2), z + Math.sin(a) * 1.5, { vx: Math.cos(a) * rand(1, 4), vy: rand(1, 4), vz: Math.sin(a) * rand(1, 4), size: rand(.12, .28), long: .5, life: rand(1.2, 2.4), color: LEAF, fall: 3, drag: 1.4, spin: rand(-9, 9), flip: rand(4, 10), floor: y + .04 }));
            for (let k = 2; k < 8; k += 2) splinters(t.x + fx * k, y + .5, t.z + fz * k, 4, 2.4);
          } else if (t.kind === 'column') {
            chips(t.x + fx * 3, y + .6, t.z + fz * 3, 18, PALE_STONE, 5, .22, 1.2);
            if (e.rubble) chips(t.x + fx * 3, y + .6, t.z + fz * 3, 14, STONE, 4, .3, 2);
          }
        } else effects.dust(e.x, y, e.z, 14, 2.6, .8);
        break;
      }
      case 'hiss':
        effects.sparks(e.x, y + (thing?.kind === 'cannon' ? 1.1 : .85), e.z, 6, GOLD, 2);
        break;
      case 'blast': {
        const nearby = near(run, e);
        // A star of two or three ticks, then a round ball of gold fire that rolls up and turns to smoke.
        effects.bits.add('star', e.x, y + 1, e.z, { size: 2.6, life: .05, color: [1.8, 1.4, .8] });
        effects.sparks(e.x, y + .8, e.z, 24, GOLD, 8);
        // On the surface it burst on, which the event names: not the highest thing over that spot.
        const by = e.y ?? y;
        fireballs.add(e.x, by + .6, e.z, e.r ?? 3);
        scorch.add(e.x, by, e.z, (e.r ?? 3) * .8);
        burst(16, a => effects.bits.add('spark', e.x, y + .6, e.z, { vx: Math.cos(a) * rand(2, 6), vy: rand(3, 8), vz: Math.sin(a) * rand(2, 6), size: rand(.1, .22), life: rand(.6, 1.2), color: GOLD, fall: 9, drag: .8 }));
        effects.dust(e.x, y, e.z, 22, 4.5, 1.3, [.32, .29, .27]);
        // Shell shards fly on arcs and lie where they land.
        for (let i = 0; i < 14; i++) {
          const a = rand(6.283), sp = rand(3, 7);
          debris.add(e.x, y + .5, e.z, { vx: Math.cos(a) * sp, vy: rand(4, 9), vz: Math.sin(a) * sp, size: [rand(.14, .24), .05, rand(.2, .34)], color: (i % 3 ? GOURD : GOURD_DARK).map(c => c * rand(.85, 1.1)), life: rand(2.6, 4), floor: y - 2 });
        }
        rig.shake(Math.min(1, .5 + .6 * nearby));
        rig.kick(1.2 * nearby);
        flash = Math.max(flash, .7 * (.4 + .6 * nearby));
        flashAt.set(e.x, y + 1.2, e.z);
        break;
      }
      case 'shot': {
        if (thing?.checkFlight) {
          // Short range. A full cloud would hide the entire flight from the gunner.
          effects.sparks(e.x, thing.y + .8, e.z, 8, GOLD, 4, e.fx, e.fz);
          rig.shake(.35 * near(run, e));
          break;
        }
        effects.bits.add('star', e.x, y + 1, e.z, { size: 3, life: .22, color: [1.8, 1.4, .8] });
        effects.sparks(e.x, y + 1, e.z, 20, GOLD, 8, e.fx, e.fz);
        burst(14, a => effects.bits.add('dust', e.x, y + 1, e.z, { vx: e.fx * rand(2, 6) + Math.cos(a), vy: rand(.4, 1.6), vz: e.fz * rand(2, 6) + Math.sin(a), size: rand(.5, .9), grow: 1.6, life: rand(.9, 1.6), color: [.72, .7, .68], alpha: .8, drag: 1.8 }));
        rig.shake(.7 * near(run, e)); rig.kick(.8 * near(run, e));
        break;
      }
      case 'creak': rig.shake(.1); break;
      case 'launch':
        effects.dust(e.x, y, e.z, 10, 2, .6);
        rig.kick(.6);
        break;
      case 'seesaw': lean.set(e.id, { side: e.side, t: 0 }); break;
      case 'grass': {
        const how = e.how;
        if (how === 'cut') {
          memory.paint(e.x, e.z, Math.max(1.4, e.r * .9), 0, 1);
          burst(10, a => effects.bits.add('leaf', e.x + Math.cos(a) * e.r * .6, y + .3, e.z + Math.sin(a) * e.r * .6, { vx: Math.cos(a) * 2, vy: rand(1.4, 3.4), vz: Math.sin(a) * 2, size: rand(.08, .15), long: .3, life: rand(.6, 1.2), color: GRASS, fall: 7, drag: 1.6, spin: rand(-12, 12), flip: rand(6, 14), floor: y + .03 }));
        } else memory.paint(e.x, e.z, Math.max(1, e.r * .6), 0, how === 'crush' ? .8 : .4);
        break;
      }
      case 'quench': case 'splash':
        if (e.tideWall) break; // The trench already throws up its own spray around him.
        burst(10, a => effects.bits.add('dust', e.x + Math.cos(a) * .4, y + rand(.2, 1.2), e.z + Math.sin(a) * .4, { vx: Math.cos(a) * .6, vy: rand(1, 2.4), vz: Math.sin(a) * .6, size: rand(.3, .6), grow: .8, life: rand(.6, 1.1), color: [.85, .88, .9], alpha: .6, drag: 1.4 }));
        break;
      case 'burnt':
        burst(4, a => effects.bits.add('crumb', e.x + Math.cos(a) * .8, y + rand(.1, .6), e.z + Math.sin(a) * .8, { vx: Math.cos(a) * .2, vy: rand(.6, 1.6), vz: Math.sin(a) * .2, size: rand(.05, .1), life: rand(1, 2), color: [.15, .13, .12], fall: -.2, drag: 1.2 }));
        break;
      case 'recede': break;
      case 'roll': splinters(e.x, y + .4, e.z, 3, 2); break;
    }
  }

  let flash = 0;
  const flashAt = new THREE.Vector3(), bursts = [];
  const fire = shared.uFire?.value;
  const scratch = { x: 0, y: 0, z: 0 };

  function update(run, frame) {
    lastRun = run;
    showParts(run);
    uniforms.uSee.value.set(run.hero.x, run.hero.y + .8, run.hero.z, run.tale?.hunt === 'active' ? 1.8 : 0);
    const dt = Math.min(.05, frame.dt || 0), mix = frame.mix ?? 1;
    if (run.tick !== seenTick || run.world !== wasWorld) {
      // A new tick of the rules: what was after is now before.
      if (run.world !== wasWorld || run.tick !== seenTick + 1) before.clear();
      for (const [id, p] of after) before.set(id, p);
      for (const [id, p] of snapshot(run)) after.set(id, p);
      if (!before.size) for (const [id, p] of after) before.set(id, p);
      seenTick = run.tick;
      wasWorld = run.world;
      paintFire(run);
    }
    for (const thing of things) {
      const slot = slots.get(thing.id), a = before.get(thing.id), b = after.get(thing.id);
      const m = (k) => a[k] + (b[k] - a[k]) * mix;
      let x = m('x'), y = m('y'), z = m('z'), tilt = m('tilt');
      let shake = 0;
      if (tremble.has(slot)) {
        const left = tremble.get(slot) - dt;
        if (left <= 0) tremble.delete(slot); else tremble.set(slot, left);
        shake = Math.max(0, left) * Math.sin(left * 90) * .25;
      }
      let dir = b.dir, yaw = b.yaw;
      if (thing.kind === 'barrel' && b.shown) {
        const moved = Math.hypot(b.x - a.x, b.z - a.z);
        const total = (spin.get(slot) ?? 0) + moved / (KINDS.barrel.r + .01) * (dt * 60);
        if (moved > 1e-4) spin.set(slot, total);
        tilt = spin.get(slot) ?? 0;
      }
      if (thing.kind === 'seesaw') {
        const l = lean.get(thing.id);
        const loadDown = run.world?.toys[9121]?.down;
        const goal = l ? -l.side * .2 : 0;
        const cur = (lean.get(-thing.id) ?? (loadDown ? goal : 0));
        const next = cur + (goal - cur) * Math.min(1, dt * 14);
        lean.set(-thing.id, next);
        tilt = Math.abs(next); dir = next < 0 ? 0 : Math.PI;
        if (thing.axis !== 'x') dir += Math.PI / 2;
      }
      set(slot, 0, x + (thing.kind === 'tree' || thing.kind === 'column' ? shake * .2 : shake * .05), y, z, b.shown);
      // A felled thing hits the ground and bounces once before it lies still.
      const bounce = bounces.get(thing.id);
      if (bounce !== undefined) {
        const t = bounce + dt;
        if (t > .7) bounces.delete(thing.id); else bounces.set(thing.id, t);
        if (b.tilt > 1.5) tilt -= .085 * Math.abs(Math.sin(t * 13)) * Math.exp(-t * 6);
      }
      set(slot, 1, tilt + (thing.kind === 'tree' ? Math.abs(shake) * .04 : 0), dir, b.heat, b.glow);
      set(slot, 2, yaw, b.scale, b.sink, m('swell'));
    }
    texture.needsUpdate = true;

    // Flames: every burning cell, every burning thing, the braziers, a hissing fuse.
    const at = flames.at.array;
    let n = 0;
    const flame = (x, y, z, size, seed, thorn = false) => {
      if (n >= 128) return;
      at[n * 4] = x; at[n * 4 + 1] = y; at[n * 4 + 2] = z;
      // Sign marks a thorn without spending another instance attribute.
      at[n * 4 + 3] = (thorn ? -1 : 1) * (Math.floor(size * 100) + (seed % 97) / 97);
      n++;
    };
    let hot = 0, hx = 0, hy = 0, hz = 0;
    const warm = (x, y, z, w) => { hot += w; hx += x * w; hy += y * w; hz += z * w; };
    for (const thing of things) {
      const st = run.world?.toys[thing.id];
      if (thing.present && !thing.present(run)) continue;
      if (thing.kind === 'brazier') { flame(thing.x, thing.y + .88, thing.z, .7, thing.id); warm(thing.x, thing.y + 1, thing.z, .6); continue; }
      if (!st) continue;
      if ((st.burn ?? 0) > run.tick && !st.broken) {
        const p = after.get(thing.id), h = Math.min(KINDS[thing.kind].h, 2.2);
        flame(p.x, p.y + h * .35, p.z, 1 + h * .45, thing.id, thing.kind === 'thorn');
        if (thing.kind === 'tree') {
          // The fire climbs the tree: flames ride its front, and the leaves it reaches fly off as embers.
          const front = -1 + 10.8 * p.heat;
          for (let i = 0; i < 3; i++) {
            const a = i * 2.1 + run.tick * .02, r = front < 4.5 ? .45 : 1.4;
            flame(p.x + Math.cos(a) * r, p.y + Math.max(0, front - .6), p.z + Math.sin(a) * r, front < 4.5 ? 1.3 : 2.2, thing.id + i);
          }
          if (front > 4 && Math.random() < .5) effects.bits.add('spark', p.x + rand(-1.5, 1.5), p.y + front, p.z + rand(-1.5, 1.5), { vx: rand(.5, 2), vy: rand(1.5, 3.5), vz: rand(-1.2, .3), size: rand(.07, .14), life: rand(1, 2), color: GOLD, fall: -.2, drag: .6, spin: rand(-6, 6) });
          if (front > 4 && Math.random() < .25) effects.bits.add('leaf', p.x + rand(-1.5, 1.5), p.y + front + .3, p.z + rand(-1.5, 1.5), { vx: rand(.3, 1.5), vy: rand(.8, 2), vz: rand(-1, .3), size: rand(.1, .2), long: .5, life: rand(1, 1.6), color: [.9, .45, .1], fall: -.1, drag: 1, spin: rand(-8, 8), flip: rand(4, 10) });
        }
        warm(p.x, p.y + 1, p.z, 1);
      }
      if (st.fuse) {
        const p = after.get(thing.id);
        flame(p.x, p.y + (thing.kind === 'cannon' ? 1.15 : .82), p.z + (thing.kind === 'cannon' ? .3 : 0), .3, thing.id + run.tick);
        if (Math.random() < .5) effects.bits.add('spark', p.x, p.y + .9, p.z, { vx: rand(-1, 1), vy: rand(1, 3), vz: rand(-1, 1), size: rand(.05, .1), life: rand(.2, .4), color: GOLD, fall: 6, drag: 2 });
      }
    }
    for (const b of bursts) {
      b.t += dt;
      const u = b.t / .5;
      if (u > 0 && u < 1) flame(b.x, b.y, b.z, b.size * Math.sin(Math.min(1, u * 2.2) * Math.PI / 2) * (1 - u * u), b.seed);
      if (u > 0 && u < 1) warm(b.x, b.y + 1, b.z, 3 * (1 - u));
    }
    for (let i = bursts.length - 1; i >= 0; i--) if (bursts[i].t > .5) bursts.splice(i, 1);
    // The grass comes last: warnings and burning things never lose their flames to a big field.
    // Every burning cell gets one flame first; the second and third of each come only while there is room.
    const extra = [];
    for (const b of run.world?.cells.burning ?? []) {
      const age = run.tick - b.at + mix, life = run.tuning.toys.burn;
      // The front is tall and new; behind it the flames sink to embers until the cell is out.
      const rise = Math.min(1, age / 18), fall = 1 - Math.min(1, Math.max(0, (age - 50) / 110)) * .8;
      const grow = rise * fall * (1 - Math.max(0, (age - life + 40) / 40));
      const x = (b.i + .5) * CELL, z = (b.j + .5) * CELL, y = ground(x, z) ?? 0;
      flame(x - .45, y, z - .3, 1.9 * grow, b.i * 31 + b.j);
      extra.push([x, y, z, grow, age, b]);
      warm(x, y, z, grow);
    }
    for (const [x, y, z, grow, age, b] of extra) {
      flame(x + .5, y, z + .4, 1.45 * grow, b.i * 17 + b.j * 3);
      if (age < 70) flame(x + .1, y, z - .6, 1.1 * grow, b.i * 7 + b.j * 13);
    }
    // Smoke and embers rise from what burns: a few at a time, so the shared particles last.
    for (const b of run.world?.cells.burning ?? []) {
      if (Math.random() > .035) continue;
      const x = (b.i + rand(.2, .8)) * CELL, z = (b.j + rand(.2, .8)) * CELL, gy = ground(x, z) ?? 0;
      if (Math.random() < .6) effects.bits.add('dust', x, gy + 1.2, z, { vx: rand(-.3, .3), vy: rand(1.2, 2.2), vz: rand(-.3, .3), size: rand(.4, .7), grow: 1.6, life: rand(1.4, 2.2), color: [.2, .19, .18], alpha: .55, drag: .6 });
      // Embers ride the wind, which blows a little east and north over the yard.
      else effects.bits.add('spark', x, gy + .8, z, { vx: rand(.6, 2), vy: rand(1.5, 3.5), vz: rand(-1.2, .2), size: rand(.05, .1), life: rand(.8, 1.8), color: GOLD, fall: -.3, drag: .7 });
    }
    flames.geometry.instanceCount = n;
    flames.at.needsUpdate = true;
    flames.material.uniforms.uTime.value += dt;
    grass.material.uniforms.uTime.value = shared.uTime.value;
    grass.near(frame.camera?.position);

    // The fire lights what is near it: the strongest heat warms the world's one fire light, with the blasts' flash.
    flash = Math.max(0, flash - dt * 4);
    if (fire) {
      if (hot > .05 || flash > 0) {
        const k = Math.min(1.6, hot * .25 + flash * 2.4), w = hot + flash * 8;
        fire.set((hx + flashAt.x * flash * 8) / w, (hy + flashAt.y * flash * 8) / w + .8, (hz + flashAt.z * flash * 8) / w, k * (.85 + .15 * Math.sin(shared.uTime.value * 11)));
      } else if (fire.w && wasOurs) fire.w = 0;
      wasOurs = hot > .05 || flash > 0;
    }

    // The ball in flight, drawn between ticks.
    let flying = 0;
    for (const cannon of things) {
      const st = run.world?.toys[cannon.id];
      if (!st?.ball) continue;
      if (flying === balls.length) { balls.push(balls[0].clone()); group.add(balls[flying]); }
      const ball = balls[flying++];
      const speed = run.tuning.toys.cannon.speed / 60;
      ball.position.set(st.ball.x - cannon.fx * speed * (1 - mix), st.ball.y, st.ball.z - cannon.fz * speed * (1 - mix));
      ball.visible = true;
      if (cannon.checkFlight) effects.bits.add('spark', ball.position.x, ball.position.y, ball.position.z, { size: .25, color: GOLD, life: .1 });
      if (Math.random() < .7) effects.bits.add('dust', ball.position.x, ball.position.y, ball.position.z, { size: rand(.2, .35), grow: .5, life: .45, color: [.7, .7, .7], alpha: .5, drag: 2 });
    }
    for (; flying < balls.length; flying++) balls[flying].visible = false;

    for (const s of smokes) {
      const sst = run.world?.toys[s.thing.id], gone = run.world?.broken.includes(s.thing.id);
      const goal = gone ? 0 : (sst?.recede ?? 0) > run.tick ? .15 : 1;
      s.material.uniforms.uLeft.value += (goal - s.material.uniforms.uLeft.value) * Math.min(1, dt * 3);
      s.mesh.visible = s.material.uniforms.uLeft.value > .01;
    }
    debris.update(dt, (x, z) => ground(x, z));
    fireballs.update(dt, shared.uTime.value);
    scorch.update(dt);
    void scratch;
  }
  let wasOurs = false;

  /** The memory of the grass from the rules: burnt cells black, burning ones glowing, wet ones dark. */
  function paintFire(run) {
    const cells = run.world?.cells;
    if (!cells) return;
    // Every change counts: a cell lit or put out, and wet grass drying, also when the counts stay the same.
    const key = cells.burning.map(b => b.k).join(';') + ':' + Object.keys(cells.spent).length + ':' + Object.entries(cells.wet).filter(([, until]) => until > run.tick).map(([k]) => k).join(';');
    if (key === paintFire.key && !cells.burning.length) return;
    paintFire.key = key;
    memory.clear(1); memory.clear(2); memory.clear(3);
    for (const k of Object.keys(cells.spent)) {
      const [i, j] = k.split(',').map(Number);
      memory.paint((i + .5) * CELL, (j + .5) * CELL, CELL * .85, 1, 1);
    }
    // A burning cell turns to stubble as its front passes: black grows from its middle out.
    for (const b of cells.burning) {
      const u = Math.min(1, (run.tick - b.at) / 70);
      memory.paint((b.i + .5) * CELL, (b.j + .5) * CELL, CELL * .85, 3, 1);
      memory.paint((b.i + .5) * CELL, (b.j + .5) * CELL, CELL * (.3 + .6 * u), 1, Math.min(1, u * 1.4));
    }
    for (const [k, until] of Object.entries(cells.wet)) {
      if (until <= run.tick) continue;
      const [i, j] = k.split(',').map(Number);
      memory.paint((i + .5) * CELL, (j + .5) * CELL, CELL * .85, 2, 1);
    }
  }

  function reset(run) {
    lastRun = run;
    before.clear(); after.clear();
    seenTick = -1; wasWorld = null;
    debris.reset(); fireballs.reset(); scorch.reset();
    memory.clear(0); memory.clear(1); memory.clear(2); memory.clear(3);
    paintFire.key = '';
    spin.clear(); tremble.clear(); lean.clear();
  }

  function dispose() {
    geometry.dispose(); material.dispose(); texture.dispose();
    flames.geometry.dispose(); flames.material.dispose();
    for (const pool of [fireballs, scorch]) { pool.mesh.geometry.dispose(); pool.mesh.material.dispose(); }
    debris.mesh.geometry.dispose(); debris.mesh.material.dispose(); ball.geometry.dispose(); ball.material.dispose();
    grass.geometry.dispose(); grass.material.dispose(); memory.texture.dispose();
    for (const s of smokes) { s.mesh.geometry.dispose(); s.material.dispose(); }
  }

  void whole;
  return { group, update, event, reset, dispose, memory };
}
