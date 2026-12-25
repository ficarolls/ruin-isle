// The vigil of the Last Keeper (picture world-A): a long bridge over a sea of clouds between kneeling guardians with
// bowls of fire, a round square, the temple on its mountain in the eye of a storm, a bitten moon, four pillars of light.
// Sizes come from levels/vigil/land.js; the stone from public/vigil.glb and the guardians from public/guardian.glb.
import * as THREE from 'three';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
import { createRun, step } from '../../../sim.js';
import { BRAZIERS, BRIDGE, CLOUDS, COURT, DOOR, FIRE_WALL, GUARDIAN, PILLARS, SQUARE, STAIR, STATUES, awake, ground as land } from '../../../levels/vigil/land.js';
import { makeSky } from '../../sky.js';
import { glowing, makeShaft } from '../../effects.js';
import { makeFires } from './fire.js';
import { LANTERN, kitGeometry, makeBridge } from './bridge.js';
import { makeClouds } from './clouds.js';
import { makeStorm } from './storm.js';
import { camera, heroPose, vigilShot } from './camera.js';
import { closeStatues, easePillars, layStatues, makeFightCracks, makeRuin } from './state.js';
import { smoothstep } from '../../../geometry.js';
import { heavens, mood } from './mood.js';
import { makeTavi } from './tavi.js';
import { TAKINGS } from '../../../levels/vigil/takings.js';
import { kingCrack, sacrificeLight, sacrificePose, sacrificeShot } from './sacrifice.js';
import { makeSparks } from './sparks.js';
import { ISLE, makeIsle } from './isle.js';
import { SACRIFICE } from '../../../levels/vigil/pupil.js';
import { WAKE_BURST, WAKE_GRADE as WHOLE_GRADE, WAKE_RELEASE, WAKE_SWAP, WAKE_TONE as WHOLE_TONE } from '../../colossus.js';

export const files = ['husk', 'vigil', 'guardian', 'shadow', 'hero', 'cloak'];
// The moving guardian (rig, body and clips) loads behind the first picture, while the Keeper crosses the bridge.
export const later = ['guardian-body'];
/** Whether a run must wait for the later files before its first picture: every step from the guardian on. */
export const waitsFor = run => run.stepName !== 'bridge' && run.stepName !== 'horde';
// Pictures the stage loads beside its models (the guardians' baked maps).
export const pictures = ['guardian-normal.jpg', 'guardian-occlusion.jpg'];
export const hero = 'keeper';                     // the Keeper, not the apprentice (view.js loads keeper.glb)
// The crowd is drawn by view/horde.js: these are the most of each that ever stand on the square at once.
export const foes = { husk: 24, soldier: 2, colossus: 1, shadow: 1 };

// Warm pools: the nearest fires light the stone round them, so the way is warm pools and cold stretches.
const LAMPS = 8;
const LAMP = /* glsl */`
vec3 lamp = vec3(0.);
for (int i = 0; i < ${LAMPS}; i++) {
  vec3 to = uLamps[i].xyz - vAt; float far = length(to);
  float reach = max(1. - far / uLamps[i].w, 0.);
  lamp += vec3(2.0, .95, .40) * reach * reach * clamp((dot(n, to / max(far, .01)) + .35) / 1.35, 0., 1.);
}
// The bridge's lanterns stand every few metres on both walls (bridge.js LANTERN): each lights the stone round it
// without a slot of its own, unless its metre has fallen (uBridge: the z range that is gone).
if (vAt.z > ${(BRIDGE.foot - 2).toFixed(2)} && abs(vAt.x) < ${(LANTERN.x + 2).toFixed(1)}) {
  float k = floor((vAt.z - ${LANTERN.first.toFixed(3)}) / ${LANTERN.every.toFixed(1)} + .5) * ${LANTERN.every.toFixed(1)} + ${LANTERN.first.toFixed(3)};
  for (int j = -1; j <= 1; j++) for (int s = -1; s <= 1; s += 2) {
    float lz = k + float(j) * ${LANTERN.every.toFixed(1)};
    vec3 to = vec3(float(s) * ${LANTERN.x.toFixed(2)}, 1.0, lz) - vAt; float far = length(to);
    float fallen = step(uBridge.x, lz) * step(lz, uBridge.y - .01);
    float reach = max(1. - far / 5.5, 0.) * step(lz, ${BRIDGE.south.toFixed(1)}) * step(${LANTERN.first.toFixed(3)} - .1, lz) * (1. - fallen);
    lamp += vec3(1.7, .82, .34) * uFires * reach * reach * clamp((dot(n, to / max(far, .01)) + .4) / 1.4, 0., 1.);
  }
}
// The temple's own fire: the door and the two braziers always warm the court and the face round them.
for (int t = 0; t < 3; t++) {
  vec3 to = (t == 0 ? vec3(${BRAZIERS[0].x.toFixed(2)}, ${(COURT.y + 3).toFixed(1)}, ${BRAZIERS[0].z.toFixed(2)}) : t == 1 ? vec3(${DOOR.x.toFixed(1)}, ${(COURT.y + 3).toFixed(1)}, ${(DOOR.z + .6).toFixed(2)})
    : vec3(${BRAZIERS[1].x.toFixed(2)}, ${(COURT.y + 3).toFixed(1)}, ${BRAZIERS[1].z.toFixed(2)})) - vAt;
  float far = length(to), reach = max(1. - far / 15., 0.);
  lamp += vec3(1.5, .7, .26) * uFires * (t == 1 ? uDoorLight : 1.) * reach * reach * clamp((dot(n, to / max(far, .01)) + .5) / 1.5, 0., 1.);
}
outgoingLight += (diffuseColor.rgb + .03) * lamp * ao;`;
// On the awake guardian warm light is capped as skin's is (lane faces, SKIN_LIGHT): the Keeper's fire and the bowls
// warm the stone but never wash it cream.
const GIANT_LAMP = LAMP.replace('outgoingLight += (diffuseColor.rgb + .03) * lamp * ao;', /* glsl */`
if (uKeeperFire.w > 0.) {
  vec3 toFire = uKeeperFire.xyz - vAt; float d = length(toFire), falloff = max(0., 1. - d / 7.);
  float wrap = clamp((dot(n, toFire / max(d, .001)) + .35) / 1.35, 0., 1.);
  float fire = falloff * falloff * wrap * uKeeperFire.w;
  lamp += vec3(1.45, .92, .62) * (.42 * fire / (.42 + fire));
}
lamp *= .7 / (.7 + max(max(lamp.r, lamp.g), lamp.b));
lamp = mix(lamp, vec3(dot(lamp, vec3(.3, .4, .3))), .3);
// The whole statue (GIANT_LAMP_SCALE) takes the bowls' warmth as a touch on the near side, not a rose wash over him.
#ifdef GIANT_LAMP_SCALE
lamp *= GIANT_LAMP_SCALE;
#endif
outgoingLight += (diffuseColor.rgb + .03) * lamp * ao;`);
// Where a blow from the ground is coming the stone cracks and the cracks glow (four at a time, set by the fights).
const CRACKS = /* glsl */`
for (int i = 0; i < 4; i++) {
  vec4 c = uCracks[i];
  if (c.w <= 0.) continue;
  vec2 q = (vAt.xz - c.xy) / c.z; float r = length(q);
  if (r > 1.) continue;
  vec2 g = q * 3.2, cell = floor(g), f = fract(g); float d1 = 8., d2 = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y), h = hash2(cell + o + floor(c.xy)) * .9 + .05; float d = length(o + h - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  float line = 1. - smoothstep(.0, .06 + .05 * (1. - r), d2 - d1);
  outgoingLight += mix(vec3(.75, .38, 1.7), vec3(2.1, .48, .055), uCrackKing) * line * (1. - r * r) * c.w * 1.6;
}`;
// Wet stone: every lamp and lantern, and the moon, lies on the floor as a long warm streak that runs to the eye. No
// mirror: the streak is where the view ray meets the light's image under the floor, narrow across and long along.
const MOON = new THREE.Vector3(...heavens.moon.dir).normalize();
const WET = /* glsl */`
float wetness = smoothstep(.86, .97, n.y) * (.45 + .55 * vnoise(vAt.xz * .45 + 3.)) * (1. - .5 * smoothstep(.6, .9, vnoise(vAt.xz * 2.3)));
if (wetness > .01) {
  // Wet stone is darker, and holds a faint cold sheen of the sky.
  outgoingLight *= 1. - .3 * wetness;
  outgoingLight += vec3(.012, .016, .035) * wetness;
  vec3 toP = normalize(vAt - cameraPosition), across = normalize(vec3(-toP.z, 0., toP.x));
  vec3 shine = vec3(0.);
  for (int i = 0; i < ${LAMPS}; i++) {
    if (uLamps[i].y < -900.) continue;
    vec3 toM = normalize(vec3(uLamps[i].x, 2. * vAt.y - uLamps[i].y, uLamps[i].z) - cameraPosition), dd = toP - toM;
    float lat = dot(dd, across), ver = dd.y;
    shine += vec3(1.9, .9, .36) * exp(-lat * lat * 7000. - ver * ver * 200.);
  }
  if (abs(vAt.x) < ${(BRIDGE.half + .2).toFixed(1)} && vAt.z > ${BRIDGE.foot.toFixed(2)}) {
    float k0 = floor((vAt.z - ${LANTERN.first.toFixed(3)}) / ${LANTERN.every.toFixed(1)});
    for (int j = -3; j <= 3; j++) for (int s = -1; s <= 1; s += 2) {
      float lz = ${LANTERN.first.toFixed(3)} + (k0 + float(j)) * ${LANTERN.every.toFixed(1)};
      if (lz < ${LANTERN.first.toFixed(3)} - .1 || lz > ${BRIDGE.south.toFixed(1)} || (lz >= uBridge.x && lz < uBridge.y - .01)) continue;
      vec3 toM = normalize(vec3(float(s) * ${LANTERN.x.toFixed(2)}, 2. * vAt.y - .95, lz) - cameraPosition), dd = toP - toM;
      float lat = dot(dd, across), ver = dd.y;
      shine += vec3(1.5, .78, .32) * uFires * exp(-lat * lat * 9000. - ver * ver * 260.);
    }
  }
  // The temple's own fires on the court: the braziers and the door.
  if (vAt.z < ${(COURT.south + 1).toFixed(1)}) for (int t = 0; t < 3; t++) {
    vec3 L = t == 0 ? vec3(${BRAZIERS[0].x.toFixed(2)}, ${(COURT.y + 2.6).toFixed(1)}, ${BRAZIERS[0].z.toFixed(2)}) : t == 1 ? vec3(${DOOR.x.toFixed(1)}, ${(COURT.y + 3).toFixed(1)}, ${(DOOR.z - 2).toFixed(1)})
      : vec3(${BRAZIERS[1].x.toFixed(2)}, ${(COURT.y + 2.6).toFixed(1)}, ${BRAZIERS[1].z.toFixed(2)});
    vec3 toM = normalize(vec3(L.x, 2. * vAt.y - L.y, L.z) - cameraPosition), dd = toP - toM;
    float lat = dot(dd, across), ver = dd.y;
    shine += vec3(2., .95, .38) * uFires * (t == 1 ? uDoorLight : 1.) * exp(-lat * lat * 5000. - ver * ver * 160.);
  }
  vec3 moonDown = vec3(${MOON.x.toFixed(4)}, ${(-MOON.y).toFixed(4)}, ${MOON.z.toFixed(4)}), md = toP - moonDown;
  float ml = dot(md, across);
  shine += vec3(.32, .36, .55) * exp(-ml * ml * 900. - md.y * md.y * 40.);
  outgoingLight += shine * wetness * (.4 + .6 * pow(1. - max(dot(n, -toP), 0.), 2.));
}`;
const LIT = { head: `uniform vec4 uLamps[${LAMPS}]; uniform vec2 uBridge; uniform float uDoorLight, uFires, uStairWave;\n`, after: LAMP };
// The square's lanterns stand every sixth stone of its parapet (64 round): each lays a warm pool on the wet stone round
// it, the rim bright and the middle, where the fight is, quiet.
const POOLS = /* glsl */`
float sr = length(vAt.xz - vec2(${SQUARE.x.toFixed(1)}, ${SQUARE.z.toFixed(1)}));
if (sr < ${(SQUARE.r + 1).toFixed(1)} && vAt.y < 1.) {
  float sa = atan(vAt.x - ${SQUARE.x.toFixed(1)}, -(vAt.z - ${SQUARE.z.toFixed(1)}));
  if (sa < 0.) sa += 6.28318;
  float k0 = floor((sa / 6.28318 * 64. - 3.5) / 6. + .5);
  vec3 toP = normalize(vAt - cameraPosition), across = normalize(vec3(-toP.z, 0., toP.x));
  for (int j = -1; j <= 1; j++) {
    float la = ((k0 + float(j)) * 6. + 3.5) / 64. * 6.28318;
    la = mod(la, 6.28318);
    // No lantern where the parapet opens: to the bridge, the stair and the guardian's bay.
    if (abs(la - 3.14159) < .31 || la < .38 || la > 5.9 || abs(la - 1.5708) < .2) continue;
    vec3 L = vec3(sin(la) * ${(SQUARE.r + .55).toFixed(2)}, .9, -cos(la) * ${(SQUARE.r + .55).toFixed(2)});
    float far = length(L - vAt), reach = max(1. - far / 6.5, 0.);
    outgoingLight += (diffuseColor.rgb + .04) * vec3(1.5, .72, .3) * reach * reach * uFires;
    // And its streak on the wet stone, as the bridge's lanterns have.
    vec3 toM = normalize(vec3(L.x, 2. * vAt.y - L.y, L.z) - cameraPosition), dd = toP - toM;
    float lat = dot(dd, across);
    outgoingLight += vec3(1.5, .78, .32) * exp(-lat * lat * 9000. - dd.y * dd.y * 260.) * smoothstep(.86, .97, n.y) * .7 * uFires;
  }
  outgoingLight *= mix(.86, 1., smoothstep(3., 10., sr));
}`;
const FLOOR = { head: LIT.head + 'uniform vec4 uCracks[4]; uniform float uCrackKing;\n', after: LAMP + POOLS + WET + CRACKS };
const BRIDGE_LOOK = { head: LIT.head, after: LAMP + WET };
// The temple is the pale thing on the dark: moonlight washes its face from above, the court's fire warms it from below.
const TEMPLE = `
outgoingLight += diffuseColor.rgb * vec3(.17, .18, .27) * (.6 + .4 * n.y) * ao;
outgoingLight += diffuseColor.rgb * vec3(.55, .30, .12) * (1. - smoothstep(${COURT.y.toFixed(1)}, ${(COURT.y + 16).toFixed(1)}, vAt.y)) * smoothstep(${(DOOR.z - 30).toFixed(1)}, ${DOOR.z.toFixed(1)}, vAt.z) * ao;`;
// The stone's own colour under this night: pale and a little lilac, darker on the floors so bodies stand out.
const NIGHT = 0xb4b6cc, FLOOR_TINT = 0x8e90a6, TEMPLE_TINT = 0xd8d4d8;
// The guardians: the moon finds their heads and shoulders, their bowls light them from below.
// The sculpture's head, in the statue's own units (tools/vigil.py): the ball that holds it, where the face looks, its crown.
const FACE_CUT = { middle: new THREE.Vector3(0, 7.5, .6), r: 1.25,
  front: new THREE.Vector3(0, -Math.sin(.5), Math.cos(.5)), top: new THREE.Vector3(0, Math.cos(.5), Math.sin(.5)) };
const STATUE = 'diffuseColor.rgb *= 1.12; glow += diffuseColor.rgb * vec3(.10, .10, .17) * smoothstep(.0, .8, n.y);';

function picture(name, ticks, at, to, lens = 50, prepare = null) {
  const run = createRun({ seed: 7, level: 'vigil', step: name });
  prepare?.(run);
  for (let i = 0; i < ticks; i++) step(run, { x: 0, z: 0 });
  return { run, at, to, lens };
}

export async function build(kit, { vigil: file, guardian: statueFile, hero: taviFile, cloak: cloakFile }, breathe) {
  const { renderer, stone } = kit;
  const group = new THREE.Group(), parts = {};
  const scene = { dark: 0, ribs: 0 };
  const tavi = await makeTavi(kit, { hero: taviFile, cloak: cloakFile }, (x, z) => land.walk(x, z) <= .6 ? land.height(x, z) : null, breathe);
  file.scene.traverse(o => { if (o.isMesh) parts[o.name] = o; });
  const lamps = { uLamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -999, 0, 1)) }, uBridge: { value: new THREE.Vector2(1e4, 1e4) }, uDoorLight: { value: 1 }, uFires: { value: 1 }, uStairWave: { value: 1e3 } };
  const cracks = Array.from({ length: 4 }, () => new THREE.Vector4());
  const fightCracks = makeFightCracks(cracks), crackKing = { value: 0 };
  // Carvings that glow: lantern windows, coals, the temple's windows. They always burn here.
  const carve = { value: 1 };
  // Walls and the sides of steps are the pale cut stone of the temple; only what faces up is the calm dark floor.
  const WALLS = 'diffuseColor.rgb *= mix(1.55, 1., smoothstep(.55, .9, n.y));';
  // Old cut stone at a mason's scale: big blocks of lighter and darker stone, worn paler where an edge turns.
  const MASONRY = 'diffuseColor.rgb *= .86 + .26 * vnoise(floor(vAt.xz * .55 + vAt.y * .35) * 1.7 + 3.1) + .08 * vnoise(vAt.xz * 1.9 + vAt.y);';
  // What glows is fire, not paint. Coals (facing up): a dark crust broken by bright cracks that breathe. Windows and
  // lantern panes (facing out): bright low in the opening, darker up under the lintel, a little flicker.
  const EMBERS = `if (vStone.b > .5) {
  if (n.y > .55) {
    vec2 q = vAt.xz * 4.2 + vec2(uTime * .15, -uTime * .1);
    float crack = (1. - smoothstep(.02, .18, abs(vnoise(q) - .5))) + smoothstep(.6, .95, vnoise(q * 2.3 + 7.));
    glow *= .28 + 1.1 * crack * (.8 + .2 * sin(uTime * 3. + vAt.x * 2.));
  } else glow *= mix(1.15, .55, fract(vAt.y * .32 + .15)) * (.92 + .08 * vnoise(vec2(uTime * 2.1, vAt.x)));
}`;
  // The way up: the stair's lanterns (in the court's stone) light one after another from its foot to the door.
  const STAIR_WAVE = `if (vStone.b > .5) {
  if (abs(abs(vAt.x) - ${(STAIR.half + .35).toFixed(2)}) < .6 && vAt.z < ${(STAIR.from + 1).toFixed(1)} && vAt.z > ${(STAIR.to - 1).toFixed(1)}) {
    // They burn low while the King waits; each flares as the wave reaches it and stays lit, then all sink before the next.
    if (uStairWave < 100.) {
      float sw = uStairWave - (${STAIR.from.toFixed(1)} - vAt.z) / 16.;
      float lit = smoothstep(0., .12, sw) * (1. - smoothstep(4., 5.6, uStairWave));
      glow *= .22 + 1.3 * lit + 2.4 * exp(-sw * sw * 30.) * step(0., sw);
    }
  }
}`;
  const floor = stone({ tint: FLOOR_TINT, moss: 0, carve, key: 'vigil-floor', ...FLOOR, albedo: WALLS + STAIR_WAVE, uniforms: { ...lamps, uCracks: { value: cracks }, uCrackKing: crackKing } });
  const rock = stone({ tint: NIGHT, moss: 0, carve, key: 'vigil-stone', ...LIT, albedo: MASONRY + EMBERS, uniforms: lamps });
  const temple = stone({ tint: TEMPLE_TINT, moss: 0, carve, key: 'vigil-temple', head: LIT.head, after: LAMP + TEMPLE, albedo: MASONRY + EMBERS, uniforms: lamps });
  // The rock under everything: darker than the cut stone, its tops catching the moon, its feet lost in the clouds.
  const cliff = stone({ tint: 0x6c7196, moss: 0, key: 'vigil-rock', ...LIT, uniforms: lamps,
    // Rock breaks in planes: the facets of its own triangles take the moon, not a smooth blob's gradient.
    albedo: `n = normalize(mix(n, normalize(cross(dFdx(vAt), dFdy(vAt))), .7));
diffuseColor.rgb *= mix(.55, 1.2, smoothstep(.4, .9, n.y)) * (.8 + .35 * vnoise(vec2(vAt.y * 1.6, vAt.x * .06 + vAt.z * .06)));
diffuseColor.rgb *= mix(.35, 1., smoothstep(${(CLOUDS - 2).toFixed(1)}, ${(CLOUDS + 18).toFixed(1)}, vAt.y));` });

  // Still stone: one draw for each material.
  for (const [name, material, cast] of [['square', floor, false], ['court', floor, true], ['temple', temple, true], ['piers', rock, false], ['mountain', cliff, false]]) {
    const mesh = parts[name];
    mesh.material = material;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  // Separate just the rail's triangles, so both the floor and its shadow use opaque geometry.
  const square = parts.square, shape = kitGeometry(square), pos = shape.attributes.position;
  const railIndices = [], floorIndices = [], indices = shape.index?.array;
  for (let i = 0; i < (indices?.length ?? pos.count); i += 3) {
    const a = indices?.[i] ?? i, b = indices?.[i + 1] ?? i + 1, c = indices?.[i + 2] ?? i + 2;
    const x = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const y = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    const z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const rail = x > SQUARE.r - 1 && Math.abs(z - GUARDIAN.z) < GUARDIAN.size * 5 && y > .055;
    (rail ? railIndices : floorIndices).push(a, b, c);
  }
  const railShape = shape.clone();
  shape.setIndex(floorIndices); railShape.setIndex(railIndices);
  square.geometry = shape;
  square.position.set(0, 0, 0); square.quaternion.identity(); square.scale.setScalar(1);
  const bayRail = new THREE.Mesh(railShape, floor);
  bayRail.receiveShadow = true;
  group.add(bayRail);
  // The larger waking statue overhangs the original bay's narrow slab. Keep a visible
  // stone apron under the whole folded silhouette, level with the square.
  const ledgeShape = new THREE.BoxGeometry(7.6, 1.65, 8.4);
  ledgeShape.setAttribute('color', new THREE.Float32BufferAttribute(
    Array.from({ length: ledgeShape.attributes.position.count }, () => [1, .22, 0, 1]).flat(), 4));
  const ledge = new THREE.Mesh(ledgeShape, rock);
  ledge.name = 'Guardian bay plinth';
  ledge.position.set(GUARDIAN.x + .25, -.85, GUARDIAN.z);
  ledge.receiveShadow = true;
  group.add(ledge);
  await breathe();

  // The bridge: one baked mesh whose metres fall in its shader once the guardian is up.
  const shapes = name => kitGeometry(parts[name]);
  const bridge = makeBridge(shapes, stone, { tint: FLOOR_TINT, carve, ...BRIDGE_LOOK, walls: WALLS, uniforms: lamps });
  group.add(bridge.mesh);
  // The gap in the baked parapet widens when the guardian grabs it. Its stones stay on the square.
  const rubble = new THREE.InstancedMesh(shapes('k_rock'), rock, 22);
  const piece = new THREE.Object3D();
  for (let i = 0; i < rubble.count; i++) {
    const side = i % 2 ? 1 : -1;
    piece.position.set(SQUARE.r - .1 - (i % 5) * .43, .12 + (i % 3) * .1, side * (2.1 + (i % 11) * .34));
    piece.rotation.set(i * .69, i * 2.4, i * .41);
    piece.scale.set(.65 + i % 3 * .2, .45 + i % 4 * .06, .55 + i % 5 * .11);
    piece.updateMatrix();
    rubble.setMatrixAt(i, piece.matrix);
  }
  rubble.visible = false;
  rubble.receiveShadow = true;
  group.add(rubble);
  await breathe();

  // The guardians: one kneeling shape, near ones full and far ones light, each a slot in two instanced draws.
  const nodes = {};
  statueFile.scene.traverse(o => { nodes[o.name] = o; });
  // A phone draws the lighter near shape; both wear the same baked maps, so the form is the same.
  const kneel = { near: kitGeometry(kit.phone && nodes.statue_near_phone ? nodes.statue_near_phone : nodes.statue_near), far: kitGeometry(nodes.statue_far) };
  const bowlLocal = nodes.bowl.position.clone();
  const statues = [...STATUES, GUARDIAN];
  const guardianIndex = statues.length - 1;
  // The sculpture's maps: the form in the normal map, the deep folds in the occlusion map (stored as its base colour).
  // They ship as two pictures beside guardian.glb (tools/vigil.py sculpt), loaded with the place.
  const maps = nodes.statue_near.geometry.attributes.uv ? await Promise.all(['normal', 'occlusion'].map(kind => new THREE.TextureLoader().loadAsync(`./${pictures[kind === 'normal' ? 0 : 1]}`).catch(() => null))) : [null, null];
  for (const map of maps) if (map) { map.colorSpace = THREE.NoColorSpace; map.flipY = false; }
  // The map is baked in Blender's tangent space; without tangents three.js builds its own from screen derivatives, whose
  // green runs the other way (as GLTFLoader does for such maps).
  // The occlusion is read at the normal map's UV, which exists only with a normal map.
  const sculpted = { normalMap: maps[0], normalScale: new THREE.Vector2(1, -1) }, occlusion = maps[0] && maps[1];
  // The baked normal gives the carving, the mesh's own smooth normal the light: the toon light's hard bands would
  // otherwise break into ragged patches where the moon falls full on the cloak.
  const SCULPT = (occlusion ? 'ao *= .55 + .45 * texture2D(uOcclusion, vNormalMapUv).r;' : '') +
    (sculpted.normalMap ? 'n = normalize(mix(normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz), n, .45));' : '');
  const statueCover = { value: new THREE.Vector4() };
  // Only stone in the sight line to the Keeper's silhouette gives way, leaving the sculpture standing.
  const STATUE_COVER = `if (uStatueCover.w > .5) {
    vec3 towardKeeper = uStatueCover.xyz - cameraPosition, towardStone = vAt - cameraPosition;
    float depth = length(towardStone);
    vec3 ray = towardStone / max(depth, .01);
    float along = dot(towardKeeper, ray);
    if (along > depth && length((towardKeeper - ray * along) * vec3(1., .6, 1.)) < .85 && hash1(floor(gl_FragCoord.xy)) > .25) discard;
  }`;
  const statueStone = stone({ tint: 0xe4e4f2, moss: 0, key: 'vigil-statue', ...LIT, head: LIT.head + 'uniform vec4 uStatueCover;\n' + (occlusion ? 'uniform sampler2D uOcclusion;\n' : '') + (sculpted.normalMap ? '#define NO_WORN\n' : ''),
    albedo: STATUE + SCULPT + STATUE_COVER, uniforms: { ...lamps, uStatueCover: statueCover, ...(occlusion ? { uOcclusion: { value: occlusion } } : {}) } });
  if (sculpted.normalMap) {
    statueStone.normalMap = sculpted.normalMap;
    statueStone.normalScale.copy(sculpted.normalScale);
  }
  // The calm face the guardian ends with: the sculpture's own head (the young face, eyes closed, its hair), cut from
  // the kneeling statue's mesh in a ball round the head, in the statue's units round the ball's middle. It looks
  // forward and a little down at its bowl (front); its crown leans back (top). The end lays it on its cheek.
  // It is held close in the end's last shots, so a phone too cuts it from the full sculpture (a few thousand triangles)
  // and keeps only the head's own points.
  const fallenFace = (() => {
    const whole = kit.phone && nodes.statue_near_phone ? kitGeometry(nodes.statue_near) : kneel.near;
    const cut = FACE_CUT, at = whole.attributes.position, index = whole.index, v = new THREE.Vector3(), keep = [], remap = new Map();
    const inside = i => v.fromBufferAttribute(at, i).distanceTo(cut.middle) < cut.r;
    for (let t = 0; t < index.count; t += 3) {
      const a = index.getX(t), b = index.getX(t + 1), c = index.getX(t + 2);
      if (inside(a) && inside(b) && inside(c)) for (const i of [a, b, c]) {
        if (!remap.has(i)) remap.set(i, remap.size);
        keep.push(remap.get(i));
      }
    }
    const geometry = new THREE.BufferGeometry(), from = [...remap.keys()];
    for (const [name, attribute] of Object.entries(whole.attributes)) {
      const size = attribute.itemSize, values = new Float32Array(from.length * size);
      from.forEach((i, k) => { for (let j = 0; j < size; j++) values[k * size + j] = attribute.array[i * size + j]; });
      geometry.setAttribute(name, new THREE.BufferAttribute(values, size));
    }
    geometry.setIndex(keep);
    geometry.translate(-cut.middle.x, -cut.middle.y, -cut.middle.z);
    geometry.computeBoundingSphere();
    // In the end's last shots the warm light of the Keeper's blade falls on it from one side (warm: xyz, strength).
    const warm = { value: new THREE.Vector4() };
    const material = stone({ tint: 0xe4e4f2, moss: 0, key: 'vigil-fallen-face', ...LIT,
      head: LIT.head + 'uniform vec4 uFaceWarm;\n' + (occlusion ? 'uniform sampler2D uOcclusion;\n' : '') + (sculpted.normalMap ? '#define NO_WORN\n' : ''),
      albedo: STATUE + SCULPT + /* glsl */`
        // Laid on the stone, it darkens toward where it touches: the floor shades its underside.
        diffuseColor.rgb *= mix(.38, 1., smoothstep(${(GUARDIAN.y - .05).toFixed(2)}, ${(GUARDIAN.y + .4).toFixed(2)}, vAt.y));
        vec3 toWarm = uFaceWarm.xyz - vAt; float warmFar = length(toWarm), warmFall = max(0., 1. - warmFar / 3.4);
        glow += diffuseColor.rgb * vec3(1.6, .74, .26) * uFaceWarm.w * warmFall * warmFall * clamp((dot(n, toWarm / max(warmFar, .001)) + .1) / 1.1, 0., 1.);`,
      uniforms: { ...lamps, uFaceWarm: warm, ...(occlusion ? { uOcclusion: { value: occlusion } } : {}) } });
    if (sculpted.normalMap) { material.normalMap = sculpted.normalMap; material.normalScale.copy(sculpted.normalScale); }
    return { geometry, material, warm, front: cut.front, top: cut.top };
  })();
  const guardianSkin = (uniforms, shading) => stone({ tint: 0xe4e4f2, moss: 0, key: 'vigil-awake-statue',
    head: LIT.head + 'uniform vec4 uKeeperFire;\n' + shading.head, vertexHead: shading.vertexHead, vertex: shading.vertex, after: (shading.after ?? '') + GIANT_LAMP, albedo: STATUE + shading.albedo,
    uniforms: { ...lamps, uKeeperFire: kit.shared.uFire, ...uniforms } });
  // Past 1 the cracks run together and flare (the swap's flash); the pattern is fixed on the sculpture (uPlaced: where it
  // kneels), so it stays on the slabs of its shell as they fly.
  const wakeCracks = { value: 0 }, wakePlaced = { value: new THREE.Matrix4() }, wakeGone = { value: 0 };
  const wakeStone = stone({ tint: 0xe4e4f2, moss: 0, key: 'vigil-waking-sculpt', ...LIT,
    head: LIT.head + (occlusion ? 'uniform sampler2D uOcclusion;\n' : '') + (sculpted.normalMap ? '#define NO_WORN\n' : '') + 'uniform float uWakeCracks, uWakeGone;\nvarying vec3 vSculpt;\n',
    vertexHead: 'uniform mat4 uPlaced;\n', vertex: 'vSculpt = (uPlaced * vec4(position, 1.)).xyz;',
    uniforms: { ...lamps, ...(occlusion ? { uOcclusion: { value: occlusion } } : {}), uWakeCracks: wakeCracks, uWakeGone: wakeGone, uPlaced: wakePlaced, uFire: { value: new THREE.Vector4(0, 0, 0, 0) } },
    albedo: STATUE + SCULPT + /* glsl */`
      if (uWakeGone > 0. && hash1(floor(gl_FragCoord.xy) + 7.) < uWakeGone * uWakeGone) discard;
      vec2 crackAt = vec2(vSculpt.y * 1.3, (vSculpt.x + vSculpt.z) * .8);
      float branch = vnoise(crackAt * 1.7) + .4 * vnoise(crackAt * 5.3);
      float flare = clamp(uWakeCracks - 1., 0., 1.);
      float crack = 1. - smoothstep(.013, .045 + .16 * flare, abs(branch - .67));
      float light = crack * uWakeCracks * mix(smoothstep(.3, .9, vSculpt.y / 9. + vnoise(crackAt) * .4), 1., flare);
      diffuseColor.rgb *= 1. - crack * uWakeCracks * .42;
      glow += vec3(1.3, .32, 3.4) * light;
    ` });
  if (sculpted.normalMap) { wakeStone.normalMap = sculpted.normalMap; wakeStone.normalScale.copy(sculpted.normalScale); }
  const wakingSculpt = new THREE.Mesh(kneel.near, wakeStone);
  wakingSculpt.name = 'Waking kneeling guardian';
  wakingSculpt.castShadow = true; wakingSculpt.receiveShadow = false; wakingSculpt.visible = false;
  group.add(wakingSculpt);
  // Past the swap the burning statue stays a few pictures over the body that takes its place, and goes in its own light.
  const wakeGhost = new THREE.Mesh(kneel.near, wakeStone);
  wakeGhost.name = 'Waking guardian going'; wakeGhost.visible = false;
  group.add(wakeGhost);
  const near = new THREE.InstancedMesh(kneel.near, statueStone, statues.length), far = new THREE.InstancedMesh(kneel.far, statueStone, statues.length);
  // Only the near ones cast shadows: the far ones stand beyond the shadow's reach anyway.
  near.castShadow = true;
  // They take no shadows: the shadow map is too coarse for their folds, its self-shadow edges tore the moonlit cloaks.
  for (const mesh of [near, far]) {
    mesh.receiveShadow = false;
    mesh.count = 0;
    group.add(mesh);
  }
  const placed = statues.map(s => new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw), new THREE.Vector3(s.size, s.size, s.size)));
  placed[guardianIndex].decompose(wakingSculpt.position, wakingSculpt.quaternion, wakingSculpt.scale);
  wakePlaced.value.copy(placed[guardianIndex]);
  placed[guardianIndex].decompose(wakeGhost.position, wakeGhost.quaternion, wakeGhost.scale);
  // The seated statue's robe, burst off at the swap: four thick slabs of its drapery round the base (no arm, hand or
  // head: those go to dust in the flash, the moving ones are there). Each is a curved slab of stone 0.3 m thick that
  // follows the robe's outside (ROBE: its radius in the statue's units by height band and angle, measured on
  // statue_near), its top and sides broken in a few chiselled steps, its break faces flat and clean.
  const ROBE = [[3.11, 3.33, 3.31, 2.90, 3.20, 3.20, 2.89, 2.96, 2.74, 3.28, 3.29, 3.16], [2.89, 3.14, 3.18, 2.75, 2.67, 2.53, 2.21, 2.28, 2.73, 3.14, 3.16, 3.01],
    [2.58, 2.91, 2.82, 2.60, 2.68, 2.47, 1.86, 2.19, 2.46, 2.83, 2.87, 2.68], [2.49, 2.62, 2.59, 2.33, 2.66, 2.51, 1.9, 1.9, 1.92, 2.58, 2.60, 2.41]];
  const robeRadius = (a, y) => {
    const f = ((a + Math.PI) / (2 * Math.PI)) * 12 - .5, i = Math.floor(f), k = f - i, b = Math.min(2.999, Math.max(0, y / 1 - .4));
    const j = Math.floor(b), m = b - j, at = (row, n) => ROBE[row][((n % 12) + 12) % 12];
    const r0 = at(j, i) * (1 - k) + at(j, i + 1) * k, r1 = at(j + 1, i) * (1 - k) + at(j + 1, i + 1) * k;
    return r0 * (1 - m) + r1 * m;
  };
  // The two in front fall flat toward the square; the two at the back have the niche's wall behind them and come to lean.
  const SLABS = [{ a: .95, w: .95, h: 3.1, rest: Math.PI / 2 - .06 }, { a: -.95, w: .95, h: 2.8, rest: Math.PI / 2 - .06 },
    { a: 2.4, w: 1.1, h: 3.3, rest: .95 }, { a: -2.4, w: 1.1, h: 3.0, rest: 1.05 }];
  const slabStone = { value: 0 };
  const robeStone = stone({ tint: 0xa9a9ba, moss: 0, key: 'vigil-robe-slab', ...LIT,
    head: LIT.head + 'uniform float uWhole; uniform vec4 uKeeperFire;\n#define GIANT_LAMP_SCALE mix(1., mix(1.1, .5, smoothstep(.5, 4., vAt.y)), uWhole)\n#define NO_WORN\n',
    albedo: STATUE + WHOLE_TONE, after: WHOLE_GRADE + GIANT_LAMP, uniforms: { ...lamps, uWhole: slabStone, uKeeperFire: kit.shared.uFire, uFire: { value: new THREE.Vector4(0, 0, 0, 0) } } });
  const shell = SLABS.map(({ a: middle, w, h, rest }, n) => {
    const U = 9, V = 6, T = .3 / GUARDIAN.size, jag = (x, s) => .5 + .5 * Math.sin(x * 2.3 + s) * Math.sin(x * 1.1 + s * 3.1);
    // A few big chiselled steps on the top and the sides, not a torn edge.
    const top = u => h * (.78 + .22 * Math.round(jag(u * 3, n) * 3) / 3);
    const edge = (v, side) => (side ? 1 : -1) * w * (.5 - .09 * Math.round(jag(v * 2.5, n * 2 + side) * 2) / 2);
    const point = (u, v, inner) => {
      const a = middle + edge(v, 0) + (edge(v, 1) - edge(v, 0)) * u, y = v * top(u);
      const r = robeRadius(a, y) + .04 + .07 * Math.sin(a * 9 + y * .6) - (inner ? T : 0);
      return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    };
    const quads = [];
    const quad = (p, q, r, t) => quads.push(p, q, r, p, r, t);
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
      const u0 = i / U, u1 = (i + 1) / U, v0 = j / V, v1 = (j + 1) / V;
      quad(point(u0, v0, 0), point(u1, v0, 0), point(u1, v1, 0), point(u0, v1, 0));
      quad(point(u1, v0, 1), point(u0, v0, 1), point(u0, v1, 1), point(u1, v1, 1));
    }
    const faces = quads.length;
    for (let i = 0; i < U; i++) {
      const u0 = i / U, u1 = (i + 1) / U;
      quad(point(u0, 1, 0), point(u1, 1, 0), point(u1, 1, 1), point(u0, 1, 1));
      quad(point(u1, 0, 0), point(u0, 0, 0), point(u0, 0, 1), point(u1, 0, 1));
    }
    for (let j = 0; j < V; j++) {
      const v0 = j / V, v1 = (j + 1) / V;
      quad(point(0, v1, 0), point(0, v1, 1), point(0, v0, 1), point(0, v0, 0));
      quad(point(1, v0, 0), point(1, v0, 1), point(1, v1, 1), point(1, v1, 0));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(quads);
    geometry.computeVertexNormals();
    // The robe's face as the statue's stone; the break faces a little paler and clean; the inside darker.
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(quads.flatMap((_, i) => i < faces ? (i % 12 < 6 ? [.95, .12, 0, 1] : [.55, .12, 0, 1]) : [1, .12, 0, 1]), 4));
    const pivot = point(.5, 0, 0), out = new THREE.Vector3(pivot.x, 0, pivot.z).normalize();
    geometry.translate(-pivot.x, -pivot.y, -pivot.z);
    const mesh = new THREE.Mesh(geometry, robeStone);
    mesh.name = `Guardian robe slab ${n}`;
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, pivot, out, axis: new THREE.Vector3(0, 1, 0).cross(out).normalize(), height: h * GUARDIAN.size, rest, landed: false };
  });
  const slabTurn = new THREE.Quaternion(), slabMove = new THREE.Matrix4(), slabStep = new THREE.Matrix4(), slabAt = new THREE.Vector3();
  /** A slab's tilt (radians out from upright) and its slide (statue units) `age` seconds after the burst: it is pushed
   *  out, topples about its foot under its own weight, lands flat with one heavy bounce and a short slide, and lies. */
  function topple(age, height, rest) {
    const k = 1.5 * 9.8 / height, dt = 1 / 120;
    let a = .1, w = 1.6, hits = 0, slide = 0, landedAt = -1;
    for (let t = 0; t < age; t += dt) {
      if (hits >= 2) break;
      w += k * Math.sin(a) * dt; a += w * dt;
      if (a >= rest) { a = rest; hits++; w = hits === 1 ? -.22 * w : 0; if (landedAt < 0) landedAt = t; }
    }
    if (landedAt >= 0) slide = .28 * (1 - Math.exp(-(age - landedAt) * 7));
    return { a, slide, landed: landedAt >= 0 };
  }
  /** The slabs `t` ticks into the wake, or lying (`t` past the wake): from the swap on, pushed off and toppling. */
  function placeShell(t, on, puff) {
    const age = Math.max(0, (t - WAKE_SWAP) / 60);
    slabStone.value = smoothstep(WAKE_SWAP, WAKE_BURST + 56, t);
    for (const s of shell) {
      s.mesh.visible = on && t >= WAKE_SWAP;
      if (!s.mesh.visible) { s.landed = false; continue; }
      const { a, slide, landed } = topple(age, s.height, s.rest);
      const push = .12 * (1 - Math.exp(-age * 12)) + slide;
      slabTurn.setFromAxisAngle(s.axis, a);
      slabMove.makeTranslation(s.pivot.x + s.out.x * push, s.pivot.y, s.pivot.z + s.out.z * push).multiply(slabStep.makeRotationFromQuaternion(slabTurn));
      s.mesh.matrix.multiplyMatrices(placed[guardianIndex], slabMove);
      s.mesh.matrixWorld.multiplyMatrices(group.matrixWorld, s.mesh.matrix);
      if (landed && !s.landed && puff) {
        // Where it struck the stone: a puff along it and a few chips.
        const mid = slabAt.set(s.pivot.x + s.out.x * (s.height / GUARDIAN.size * .55), .1, s.pivot.z + s.out.z * (s.height / GUARDIAN.size * .55)).applyMatrix4(placed[guardianIndex]);
        kit.effects?.dust(mid.x, .15, mid.z, 22, 3.2, 1.1);
        kit.effects?.dustRing?.(mid.x, .1, mid.z, 12, 1.2, 2.6);
      }
      s.landed = landed;
    }
  }
  let burst = false;
  /** The flash and the dust of the swap: the dust bursts out and rolls low along the stone, densest at the foot, a
   *  thinner veil up to the statue's chest between it and the eye; arms, hands and head go to dust and grit in the flash. */
  function burstShell(at) {
    const effects = kit.effects;
    if (!effects) return;
    const centre = new THREE.Vector3(0, 0, 0).applyMatrix4(placed[guardianIndex]);
    const dx = at.x - centre.x, dz = at.z - centre.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
    // The light bursts out of the cracks, unevenly, from all over the statue, and is gone in three or four pictures.
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39996, y = .8 + 7.4 * ((i * .43) % 1), r = 2.2 - .12 * y;
      const p = new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r).applyMatrix4(placed[guardianIndex]);
      effects.sparks(p.x, p.y, p.z, 7 + (i % 3) * 4, [1.1, .45, 2.8], 7 + (i % 4) * 2);
    }
    for (let i = 0; i < 40; i++) {
      // The low roll: out all round from the foot, more of it toward the eye.
      const f = (i * .618) % 1, a = i * 2.39996, toward = Math.max(0, Math.cos(a) * ux + Math.sin(a) * uz);
      const cx = Math.cos(a), cz = Math.sin(a), r = 3.6 + 1.4 * f, s = 3.4 + 2.6 * f + 2 * toward;
      effects.bits.add('stoneDust', centre.x + cx * r, .3 + 1.6 * ((i * .37) % 1), centre.z + cz * r, { vx: cx * s, vy: .25 + .35 * f, vz: cz * s,
        size: 2.2 + 1.3 * f, grow: 2.6 + f, life: 1.5 + .8 * f, color: [.40, .41, .48], alpha: .72, drag: 1.5, spin: f - .5, long: 1.5 });
    }
    for (let i = 0; i < 34; i++) {
      // The veil over his body between him and the eye: many small ragged puffs up to his chest (no round edge against
      // the sky), thick for the third of a second the change takes, then falling apart.
      const f = (i * .618) % 1, across = (i / 33 - .5) * 2, hgt = 1 + 5.8 * ((i * .41) % 1), r = 4 + 1.4 * f;
      effects.bits.add('stoneDust', centre.x + ux * r - uz * across * 2.6, hgt, centre.z + uz * r + ux * across * 2.6, {
        vx: ux * (1 + f) - uz * across * .8, vy: -.3 - .3 * f, vz: uz * (1 + f) + ux * across * .8,
        size: 1.5 + .9 * f, grow: 1.6 + f, life: .75 + .4 * f, color: [.40, .41, .48], alpha: .74 - .03 * hgt, drag: 1.4, spin: f - .5, long: 1 });
    }

    // Arms, hands and head: grit falling out of the flash.
    for (let i = 0; i < 30; i++) {
      const a = i * 2.39996, f = (i * .618) % 1, y = 4.2 + 3.8 * ((i * .29) % 1);
      effects.bits.add('crumb', centre.x + Math.cos(a) * (1.2 + f), y, centre.z + Math.sin(a) * (1.2 + f), {
        vx: Math.cos(a) * (1.5 + 2 * f), vy: .5 + 1.5 * f, vz: Math.sin(a) * (1.5 + 2 * f), size: .14 + .16 * f, life: 1.4, color: [.42, .42, .48], fall: 12, spin: a });
    }
    effects.dust(centre.x, .5, centre.z, 30, 5, 1.7);
  }
  const bowlAt = placed.map(m => bowlLocal.clone().applyMatrix4(m));
  const sizes = statues.map(s => s.size);
  // Their bowls: the kit's bowl, one draw.
  const bowlShape = shapes('k_bowl');
  const bowls = new THREE.InstancedMesh(bowlShape, rock, statues.length);
  // guardian.glb supplies the bowl marker; the same vigil.glb bowl mesh is drawn in every hand.
  const fallenCoals = { value: 1 };
  const fallenBowl = new THREE.Mesh(bowlShape, stone({ tint: NIGHT, moss: 0, carve: fallenCoals, key: 'vigil-fallen-bowl', ...LIT, uniforms: lamps }));
  fallenBowl.name = 'Falling bowl';
  fallenBowl.visible = false;
  fallenBowl.frustumCulled = false;
  fallenBowl.castShadow = fallenBowl.receiveShadow = true;
  bowls.castShadow = bowls.receiveShadow = true;
  const bowlMatrix = (i, show) => new THREE.Matrix4().compose(bowlAt[i].clone().add(new THREE.Vector3(0, -.15 * sizes[i], 0)), new THREE.Quaternion(), new THREE.Vector3().setScalar(show ? 2.6 * sizes[i] : 0));
  const guardianBowl = bowlMatrix(guardianIndex, true);
  statues.forEach((_, i) => bowls.setMatrixAt(i, bowlMatrix(i, true)));
  // An instanced mesh keeps the sphere it was culled by: after every move of a bowl it is measured again, or the
  // bowls of the square vanish from its own eye.
  bowls.computeBoundingSphere();
  group.add(bowls, fallenBowl);
  await breathe();

  // Fires: in every bowl, on the court's braziers and on the four beacons; glows on the stone under them.
  const flames = [
    ...bowlAt.map((b, i) => ({ x: b.x, y: b.y + .5 * sizes[i], z: b.z, size: 1.35 * sizes[i] })),
    ...BRAZIERS.map(b => ({ x: b.x, y: COURT.y + 2.45, z: b.z, size: 1.5 })),
    ...PILLARS.map(p => ({ x: p.x, y: p.y + 2.8, z: p.z, size: 5 })),
    ...bowlAt.map((b, i) => ({ x: b.x, y: statues[i].y + .05, z: b.z, size: 9, kind: 3 }))
  ];
  const beaconAt = bowlAt.length + BRAZIERS.length, glowAt = beaconAt + PILLARS.length;
  const fires = makeFires(flames);
  group.add(fires.mesh);
  const sources = [
    ...bowlAt.map((b, i) => ({ x: b.x, y: b.y + 1.2, z: b.z, reach: 9, statue: i })),
    // The square's own lanterns light the floor through POOLS, all of them, not only the nearest.
  ];
  const order = new Int16Array(sources.length), away = new Float32Array(sources.length);

  // The four pillars of light, one over each beacon, in the order the King takes the powers.
  const pillars = PILLARS.map(p => {
    const beam = makeBeacon(0xffc070, 24, 460, kit.shared.uTime);
    beam.mesh.position.set(p.x, p.y + 2.6, p.z);
    group.add(beam.mesh);
    return beam;
  });
  // The door: a deep warm glow behind its frames, the one light the whole way looks up to.
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.width + .2, DOOR.tall).translate(0, DOOR.tall / 2, 0), new THREE.ShaderMaterial({
    uniforms: { uTime: kit.shared.uTime, uDoor: { value: 1 }, uWatch: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // While he waits in the dark door, the King is only two burning eyes and the glow of his ribs (uWatch): the goal of
    // the climb, seen from the stair. The plane is 5.2 x 8.4 m: the eyes stand 6.1 m up, .3 m apart, the ribs below.
    fragmentShader: `varying vec2 vUv; uniform float uTime, uDoor, uWatch;
void main() {
  vec2 e = min(vUv, 1. - vUv); float frame = smoothstep(.0, .09, min(e.x * 1.6, e.y));
  float deep = 1. - smoothstep(.0, .55, length((vUv - vec2(.5, .18)) * vec2(1.7, 1.)));
  float k = (.35 + .65 * (1. - vUv.y * .5)) * frame * (.55 + .65 * deep) * (.93 + .07 * sin(uTime * 2.1));
  vec3 c = vec3(.025, .019, .028) + vec3(2.6, 1.35, .45) * k * uDoor + vec3(1.2, .9, .5) * deep * deep * frame * .6 * uDoor;
  if (uWatch > 0.) {
    vec2 m = (vUv - vec2(.5, 0.)) * vec2(5.2, 8.4);                       // metres from the door's foot, in its middle
    float blink = smoothstep(.0, .06, abs(fract(uTime * .23) - .5) - .02);  // a slow lid now and then
    vec2 l = vec2(abs(m.x) - .3, m.y - 6.1); l = vec2(l.x * .94 + l.y * .34 * sign(m.x), l.y * .94 - l.x * .34 * sign(m.x));
    float eye = exp(-(l.x * l.x / .012 + l.y * l.y / (.0016 * blink + 1e-5)));
    float halo = exp(-dot(l, l) / .09) * .35;
    float ribs = 0.;
    for (int i = 0; i < 4; i++) { float y = 4.95 - float(i) * .3 + .45 * m.x * m.x; ribs += exp(-pow((m.y - y) / .045, 2.)) * smoothstep(.75, .1, abs(m.x)) * step(.08, abs(m.x)); }
    float breath = .7 + .3 * sin(uTime * 1.7);
    c += uWatch * (vec3(3.2, 1.1, .3) * eye + vec3(1.6, .45, .12) * halo + vec3(1.5, .42, .1) * ribs * breath * .8);
  }
  gl_FragColor = vec4(c, 1.);
}`
  }));
  portal.position.set(DOOR.x, DOOR.y, DOOR.z - 3.95);  // just before the dark backing of the doorway (tools/vigil.py: face - 2.4)
  // Its blaze spills out over the frames: a soft halo turned to the eye.
  const halo = makeShaft(0xffb050, DOOR.width * 1.4, DOOR.tall * 1.3, .0);
  halo.mesh.position.set(DOOR.x, DOOR.y - .5, DOOR.z - .9);   // in the doorway's recess, behind the walkable threshold
  halo.uniforms.uPower.value = 1.1;
  group.add(portal, halo.mesh);

  const clouds = makeClouds();
  group.add(clouds.mesh, clouds.puffs);
  // Use the same low cloud banks as the piers, lifted into the shattered bay.
  const bayShape = new THREE.PlaneGeometry(1, 1);
  const bank = [[SQUARE.r - .35, 1.0, -2.3, 8.2], [SQUARE.r - .4, 2.0, .2, 10.0], [SQUARE.r - .3, 1.5, 2.8, 8.8],
    [GUARDIAN.x - 1, 2.8, -1.7, 11.3], [GUARDIAN.x - 1.2, 2.6, 2.1, 10.7]];
  bayShape.setAttribute('aPuff', new THREE.InstancedBufferAttribute(new Float32Array(bank.flatMap((b, i) => [b[3], i * .19])), 2));
  const bayCloud = new THREE.InstancedMesh(bayShape, clouds.puffs.material, bank.length);
  bank.forEach(([x, y, z], i) => bayCloud.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, z)));
  bayCloud.frustumCulled = false;
  bayCloud.renderOrder = clouds.puffs.renderOrder;
  bayCloud.visible = false;
  group.add(bayCloud);
  const sky = makeSky(renderer, mood, kit.phone, heavens);
  group.add(sky.dome);
  group.updateMatrixWorld(true);
  group.traverse(o => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; });
  // Tavi moves: he joins after the still stone is frozen.
  group.add(tavi.group);
  // The King's wall of fire across the stair: one tall orange flame on each of its solids.
  const wall = FIRE_WALL.court.map(() => makeShaft(0xff5a1e, 1.6, 4.6, .55));
  for (const f of wall) { f.mesh.visible = false; group.add(f.mesh); }
  const storm = makeStorm(kit.cue, heavens.eye.dir);
  group.add(storm.group);

  // Which guardians are near enough for the full shape, and whether the one that wakes still kneels.
  const stillUntil = WAKE_SWAP;
  let laid = '', woke = null, bodyUp = null, allNear = false;
  const eye = new THREE.Vector3(), laidAt = new THREE.Vector3(1e9, 0, 0);
  // The four sparks at the end (sparks.js): out of the dome, to the mountain in the east, the forest in the west, the
  // meadow far south and the bay near below; seen from the temple looking south.
  const DOME = new THREE.Vector3(0, 52, -78);
  const isle = makeIsle(heavens.moon.dir);
  group.add(isle.group);
  const sparks = makeSparks({ hammer: ISLE.mountain, flame: ISLE.forest, spear: ISLE.meadow, dawn: ISLE.bay });
  sparks.group.visible = false;
  group.add(sparks.group);
  /** All guardians between the eye and the Keeper step out of the picture (the eye may go out over
   * the square's parapet, src/view/stages/vigil/camera.js room). */
  function between(at, hero) {
    if (!hero) return [];
    const hx = hero.x - at.x, hz = hero.z - at.z, d = Math.hypot(hx, hz) || 1;
    return statues.flatMap((g, i) => {
      if (i === guardianIndex) return [];
      const gx = g.x - at.x, gz = g.z - at.z, along = (gx * hx + gz * hz) / d;
      return along > -2 && along < d && Math.abs(gx * hz - gz * hx) / d < 3.2 * (g.size ?? 1) ? [i] : [];
    });
  }
  let hidden = new Set(), hiddenKey = '', bodyHere = true;
  function placeStatues(at, up, all = false, hero = null, moving = up) {
    const hide = closeStatues(statues, at, moving ? guardianIndex : -1);
    if (!all && statueCover.value.w <= .5) for (const index of between(at, hero)) hide.add(index);
    const hideKey = [...hide].sort((a, b) => a - b).join();
    // Asked again only when the eye has moved a metre or the guardian rose: the split changes at a 32 m ring.
    if (up === woke && moving === bodyUp && at.distanceToSquared(laidAt) < 1 && all === allNear && hideKey === hiddenKey) return;
    laidAt.copy(at);
    allNear = all;
    // In the sacrifice every guardian behind them shows its full shape: the far copies read as crumpled from close by.
    // The sacrifice's eye stands south of the stub and looks north: the guardians further out on the bridge are behind it
    // and stay the cheap copies.
    // A computer draws the full sculpture out to the square's far rim; a phone keeps the light shape beyond 26 m.
    const split = layStatues(statues, at, up, guardianIndex, kit.phone ? 26 : 48, hide), every = [...split.near, ...split.far];
    const close = all ? every.filter(i => statues[i].z < at.z + 4) : split.near;
    const distant = all ? every.filter(i => statues[i].z >= at.z + 4) : split.far;
    const key = close.join() + (up ? '+' : '-') + (moving ? 'm' : 's') + (all ? '!' : '') + hideKey;
    if (hideKey !== hiddenKey) {
      // Hide each whole nearby sculpture, its bowl, flame and glow before the eye reaches it.
      for (const i of hidden) if (!hide.has(i)) {
        bowls.setMatrixAt(i, bowlMatrix(i, true));
        fires.values[i] = fires.values[glowAt + i] = 1;
      }
      for (const i of hide) if (!hidden.has(i)) {
        bowls.setMatrixAt(i, ZERO);
        fires.values[i] = fires.values[glowAt + i] = 0;
      }
      hidden = hide;
      hiddenKey = hideKey;
      bowls.instanceMatrix.needsUpdate = true;
      bowls.computeBoundingSphere();
    }
    if (key === laid) return;
    laid = key;
    woke = up;
    bodyUp = moving;
    wakingSculpt.visible = up && !moving && !hide.has(guardianIndex);
    close.forEach((i, k) => near.setMatrixAt(k, placed[i]));
    distant.forEach((i, k) => far.setMatrixAt(k, placed[i]));
    near.count = close.length;
    far.count = distant.length;
    near.instanceMatrix.needsUpdate = far.instanceMatrix.needsUpdate = true;
    near.computeBoundingSphere();
    far.computeBoundingSphere();
    bowls.setMatrixAt(guardianIndex, bowlMatrix(guardianIndex, !up && !hide.has(guardianIndex)));
    bowls.instanceMatrix.needsUpdate = true;
    bowls.computeBoundingSphere();
    fallenBowl.visible = up && !spilled && !hide.has(guardianIndex);
    fires.values[guardianIndex] = fires.values[glowAt + guardianIndex] = up || hide.has(guardianIndex) ? 0 : 1;
    fires.changed();
  }

  const shown = { pillars: [1, 1, 1, 1] };
  let drinkBase = null;
  const bowlEuler = new THREE.Euler();
  const falling = new THREE.Matrix4(), bowlPos = new THREE.Vector3(), bowlRotation = new THREE.Quaternion(), bowlScale = new THREE.Vector3().setScalar(2.6 * GUARDIAN.size);
  let flare = 0, lastRun = null, spilled = false, strideAt = -Infinity;
  const goneNow = [1e4, 1e4];
  const views = [
    picture('bridge', 2, [0, 4.6, 75], [0, 5, 40], 50),
    picture('horde', 70, [0, 9, 17], [0, 0, -3], 52, run => { run.enemies = []; Object.assign(run.story, { wave: 2, waveAt: run.tick + 1 }); }),
    picture('king', 5, [6, 5, -2], [0, 6, -30], 50)
  ];
  return {
    name: 'vigil', group, mood, camera, views,
    // The sacrifice has its own eye; the duels' shots hold everywhere else.
    // A scripted scene of the page (the opening, src/main.js) owns the eye while it plays (rig.shot.scripted).
    shot: (run, rig, hero, real, calm) => rig.shot.scripted || sacrificeShot(run, rig, calm) || vigilShot(run, rig, hero, real, calm), reach: 26, sea: CLOUDS, floor: land.height,
    // The fights write here where the stone cracks before a blow from the ground: (x, z, radius, glow 0-1).
    cracks,
    // The four pillars as shown (0-1), for the lab and the tests.
    pillars: shown.pillars,
    // Where the one that wakes kneels and where its bowl is, for the duel's own picture.
    heroPose: (run, hero, mix, rig) => sacrificePose(run, mix) ?? heroPose(run, hero, mix, rig),
    /** Whether the moving guardian's file has come (view.js); until then the still one keeps the bay. */
    guardianBody(here) { bodyHere = here; },
    guardian: { ...GUARDIAN, phone: kit.phone, stillUntil, bowl: guardianBowl.clone(), statueHead: FACE_CUT.middle.clone().applyMatrix4(placed[guardianIndex]), matrix: placed[guardianIndex].clone(), skin: guardianSkin, ruin: makeRuin(), face: fallenFace },
    ground: (x, z) => lastRun && land.hole(x, z, lastRun) ? null : land.walk(x, z) <= .6 ? land.height(x, z) : null,
    reset(run) {
      lastRun = run;
      // The eye of a new run starts from this run's step: the rig reads the camera's numbers right after this.
      camera.frame(run);
      laid = '';
      laidAt.set(1e9, 0, 0);
      woke = null;
      bodyUp = null;
      flare = 0; strideAt = -Infinity;
      spilled = false;
      wakingSculpt.visible = false; wakeCracks.value = 0;
      bayRail.visible = true; rubble.visible = bayCloud.visible = false;
      tavi.reset();
      for (let i = 0; i < 4; i++) shown.pillars[i] = run.story?.pillars?.[i] ?? 1;
      fightCracks.reset();
    },
    dispose() { sky.dispose(); },                     // view.js frees every geometry and material under group
    event(e, run) {
      // The bowls flare and burn what is left of a wave.
      if (e.type === 'flare') flare = 1;
      if (e.type === 'stride' && e.enemyType === 'colossus') strideAt = run.tick;
      if (e.type === 'rise' && e.enemyType === 'colossus' || e.type === 'retry') spilled = false;
      fightCracks.event(e, run);
    },
    update(run, frame) {
      lastRun = run;
      tavi.update(run, frame, sacrificePose(run, frame.mix ?? 1));
      eye.copy(frame.camera.position);
      statueCover.value.set(run.hero.x, run.hero.y + 1.15, run.hero.z, Number(camera.coverActive(run)));
      const waking = run.enemies.find(e => e.type === 'colossus' && e.state === 'wake');
      const wakeAge = waking ? waking.stateTick + (frame.mix ?? 1) : 0;
      // The cracks spread, then run together and flare just before the swap, and die on the flying slabs.
      wakeCracks.value = waking ? smoothstep(22, 118, wakeAge) * (1 - .85 * smoothstep(WAKE_SWAP + 2, WAKE_SWAP + 44, wakeAge))
        + 1.3 * smoothstep(114, WAKE_SWAP - 1, wakeAge) * (1 - smoothstep(WAKE_SWAP + 2, WAKE_SWAP + 9, wakeAge)) : 0;
      // The robe's slabs lie where they fell for the rest of the place (until a new run starts the wake again).
      wakeGhost.visible = !!waking && bodyHere && wakeAge >= WAKE_SWAP && wakeAge < WAKE_SWAP + 9;
      wakeGone.value = wakeGhost.visible ? smoothstep(WAKE_SWAP, WAKE_SWAP + 8, wakeAge) : 0;
      placeShell(waking ? wakeAge : 1e4, awake(run) && bodyHere && run.stepName !== 'fall', frame.dt > 0 && !!waking);
      // A slab lying by the eye (the end's low eye stands by the niche) would fill the picture: not drawn so near it.
      if (frame.camera) for (const slab of shell) if (slab.mesh.visible) {
        slabAt.setFromMatrixPosition(slab.mesh.matrixWorld);
        if (slabAt.distanceTo(frame.camera.position) < 6) slab.mesh.visible = false;
      }
      if (waking && bodyHere && wakeAge >= WAKE_SWAP - 3 && !burst && frame.dt > 0) { burst = true; burstShell(eye); }
      if (!waking) burst = false;
      placeStatues(eye, awake(run), run.stepName === 'fall', run.hero,
        awake(run) && bodyHere && (!waking || waking.stateTick + (frame.mix ?? 1) >= stillUntil));
      fightCracks.update(run);
      crackKing.value = run.stepName === 'king' || run.stepName === 'fall' ? 1 : 0;
      bridge.update(run, frame.mix ?? 1);
      const [from, to] = bridge.gone(run, goneNow);
      lamps.uBridge.value.set(from, to);
      // The pillars follow the run; a dying one sinks in a second.
      const dt = frame.real;
      const king = run.enemies.find(e => e.type === 'shadow');
      easePillars(shown.pillars, run, dt, 1);
      const arrival = king?.state === 'wake' && run.story.wakeAt !== null ? (king.stateTick + frame.mix) / run.tuning.king.wake : Infinity;
      const dark = smoothstep(0, .12, arrival) * (1 - smoothstep(.62, .97, arrival));
      lamps.uDoorLight.value = 1 - .995 * dark;
      halo.uniforms.uPower.value = 1.1 * (1 - .995 * dark);
      let moved = false;
      const life = fires.values, set = (i, value) => { if (life[i] !== value) { life[i] = value; moved = true; } };
      if (woke && (waking || !spilled)) {
        const t = waking ? waking.stateTick + frame.mix : 270;
        // Held in the statue's hands, then in his: it falls when his hands let go (WAKE_RELEASE) and spills on the stone.
        const spill = WAKE_RELEASE + 36;
        const drop = Math.max(0, Math.min(1, (t - WAKE_RELEASE) / 36));
        const tip = smoothstep(96, 128, t) * .5 + smoothstep(WAKE_RELEASE - 6, WAKE_RELEASE + 4, t) * .5;
        const gut = (1 - smoothstep(28, 59, t)) * (.8 + .2 * Math.cos(t * .75));
        guardianBowl.decompose(bowlPos, bowlRotation, bowlScale);
        bowlPos.y = .38 + (bowlPos.y - .38) * (1 - drop * drop);
        bowlPos.x += Math.sin(GUARDIAN.yaw) * drop * 3.2;
        bowlPos.z += Math.cos(GUARDIAN.yaw) * drop * 3.2 - drop * .7;
        bowlRotation.setFromEuler(bowlEuler.set(drop * 1.65, drop * 2.0, tip * .13 + drop * .95));
        fallenBowl.visible = t < spill;
        fallenBowl.matrix.copy(falling.compose(bowlPos, bowlRotation, bowlScale));
        fallenBowl.matrixWorld.multiplyMatrices(group.matrixWorld, fallenBowl.matrix);
        fallenCoals.value = gut;
        set(guardianIndex, gut);
        set(glowAt + guardianIndex, gut);
        fires.violet(guardianIndex, smoothstep(0, 26, t));
        fires.pull.value = smoothstep(167, 215, t) * (1 - smoothstep(245, 270, t));
        if (waking && t >= WAKE_RELEASE && t < spill && frame.dt > 0) {
          kit.effects?.sparks(bowlPos.x, bowlPos.y + .4, bowlPos.z, 4, [2.6, 1.2, .23], 4);
        }
        if (waking && t >= spill && !spilled && frame.dt > 0) {
          spilled = true;
          kit.effects?.sparks(bowlPos.x, bowlPos.y + .5, bowlPos.z, 70, [2.6, 1.2, .23], 8);
          kit.effects?.dust(bowlPos.x, bowlPos.y, bowlPos.z, 32, 3.5, .85);
          for (let i = 0; i < 22; i++) {
            const a = i * 2.4;
            kit.effects?.bits.add('crumb', bowlPos.x, .45, bowlPos.z, { vx: Math.cos(a) * 4.2, vy: 1.2 + i % 5 * .5, vz: Math.sin(a) * 4.2,
              size: .22 + i % 4 * .15, life: 1.65, color: [.42, .40, .52], fall: 10, spin: a });
          }
        }
        // The braced hand is visible in the burst just before the rail breaks under it.
        bayRail.visible = t < WAKE_BURST;
        rubble.visible = !bayRail.visible;
        bayCloud.visible = t >= WAKE_BURST && t < 198;
        if (!waking) spilled = true;
      } else if (!woke) {
        fallenBowl.visible = false;
        rubble.visible = bayCloud.visible = false; bayRail.visible = true; spilled = false;
        fires.violet(guardianIndex, 0);
        fires.pull.value = 0;
      }
      for (let i = 0; i < 4; i++) {
        pillars[i].uniforms.uPower.value = 2.4 * shown.pillars[i] ** 2;
        // The shaft shader sizes its own billboard: the model scale does not change its height.
        pillars[i].uniforms.uSize.value.y = 460 * Math.max(.002, shown.pillars[i] ** 1.5);
        pillars[i].mesh.visible = shown.pillars[i] > .005;
        set(beaconAt + i, shown.pillars[i]);
      }
      flare = Math.max(0, flare - dt / 1.6);
      for (let i = 0; i < bowlAt.length; i++) if (!(woke && i === guardianIndex) && !hidden.has(i)) set(glowAt + i, 1 + flare * 2);
      if (moved) fires.changed();
      storm.update(frame, frame.calm, frame.camera, run.stepName === 'colossus', run.stepName === 'fall');
      // The nearest fires light the stone round the hero: distances once, then an insertion sort by hand (no garbage).
      const hx = run.hero.x, hz = run.hero.z;
      for (let i = 0; i < sources.length; i++) away[i] = (sources[i].x - hx) ** 2 + (sources[i].z - hz) ** 2;
      for (let i = 0; i < sources.length; i++) {
        let j = i;
        for (; j > 0 && away[order[j - 1]] > away[i]; j--) order[j] = order[j - 1];
        order[j] = i;
      }
      for (let i = 0; i < LAMPS; i++) {
        const s = sources[order[i]], flicker = .88 + .12 * Math.sin(frame.time * (7 + i) + i * 1.7) * Math.sin(frame.time * 3.1 + i);
        const tremble = frame.calm ? 0 : Math.max(0, 1 - (run.tick - strideAt) / 18) * Math.sin(frame.time * 32);
        const out = hidden.has(s.statue) || s.statue === guardianIndex && woke && life[guardianIndex] <= .01;
        lamps.uLamps.value[i].set(s.x, out ? -999 : s.y, s.z, s.reach * (flicker + .12 * tremble) * (s.statue !== undefined ? 1 + flare * .6 : 1));
      }
      // While the Keeper climbs to him the door is dark and the bowls gutter; then his fire closes the stair.
      const waiting = run.stepName === 'king' && run.story.wakeAt === null, arena = run.stepName === 'king' && run.story.arena;
      // The way up: while the King waits and the Keeper is not on the stair, its lanterns light from the foot to the door
      // with Tavi's call (2.5 s into the step), and again every 6 s.
      const below = run.hero.z > STAIR.from - 1, since = (run.stepTick - 150) / 60;
      lamps.uStairWave.value = waiting && below && since >= 0 ? since % 6 : 1e3;
      if (waiting) {
        // The door stands dark, but a red-gold light falls from it down the court toward the Keeper, breathing with him.
        lamps.uDoorLight.value = .34 + .06 * Math.sin(frame.time * 1.7);
        halo.uniforms.uPower.value = .05;
        for (let i = 0; i < bowlAt.length; i++) if (!(woke && i === guardianIndex) && !hidden.has(i)) set(glowAt + i, .3 + .18 * Math.sin(frame.time * (3.1 + i * .37) + i));
        if (moved) fires.changed();
      }
      wall.forEach((f, i) => {
        const spot = arena && FIRE_WALL[arena][i];
        f.mesh.visible = !!spot;
        if (!spot) return;
        f.mesh.position.set(spot.x, land.height(spot.x, spot.z), spot.z);
        // An eye behind the curtain sees through it: a flame near the eye fades, so the red never fills the picture.
        const near = THREE.MathUtils.smoothstep(Math.hypot(eye.x - spot.x, eye.z - spot.z), 1.5, 5);
        f.uniforms.uPower.value = (1.6 + .5 * Math.sin(frame.time * 7.3 + i * 1.9) * Math.sin(frame.time * 2.9 + i)) * near;
      });
      if (arena && frame.dt > 0 && Math.random() < frame.dt * 10) {
        const spot = FIRE_WALL[arena][Math.floor(Math.random() * FIRE_WALL[arena].length)];
        kit.effects?.sparks(spot.x, land.height(spot.x, spot.z) + 1.2, spot.z, 3, [2.6, 1.1, .3], 3);
      }
      // Tavi's lantern takes the farthest of the nearest fires' places: it lights the stone round him.
      if (tavi.lamp.w > 0) lamps.uLamps.value[LAMPS - 1].copy(tavi.lamp);
      // The sacrifice: every fire out, temple and windows dark; one warm light, the fire in the King's ribs.
      sacrificeLight(run, scene);
      if (run.stepName === 'fall') {
        const st = run.stepTick + frame.mix, S = SACRIFICE;
        // One breath of his mask cracking (lane faces' king.js shows the old eyes).
        const face = globalThis.__faces?.live?.king;
        if (face?.want) {
          const c = kingCrack(st);
          face.want.crack = c.crack; face.want.crackSeconds = c.seconds; face.want.burn = 1 - c.sink;
          // As his fires sink he lowers his head toward the Keeper, as if something inside had heard him; at the jolt it
          // snaps back up (lane faces' want.bow eases down slowly, back fast).
          face.want.bow = c.bow;
        }
        sparks.group.visible = st >= S.sparks && st < S.alone;
        isle.group.visible = st >= S.sparks + 150 && st < S.alone;          // the high shot only
        if (sparks.group.visible) sparks.update((st - S.sparks) / 60, DOME, eye);
        if (isle.group.visible) isle.update(st / 60);
      } else sparks.group.visible = isle.group.visible = false;
      // The sacrifice puts every fire out; the temple's windows (the carved glow) burn on until the lights die.
      lamps.uFires.value = scene.dark ? 0 : 1;
      carve.value = scene.dark ? scene.windows ?? 0 : 1;
      if (scene.dark) {
        for (let i = 0; i < LAMPS; i++) lamps.uLamps.value[i].set(0, -999, 0, 0);
        lamps.uDoorLight.value = 0;
        halo.uniforms.uPower.value = 0;
        for (let i = 0; i < life.length; i++) set(i, 0);
        if (moved) fires.changed();     // the first dark frame only: after it every fire already stands at 0
        if (king) kit.shared.uFire.value.set(king.x, land.height(king.x, king.z) + 3.4, king.z, scene.ribs);
      }
      // Taking 3: the King drinks ALL light. While the Dawn pours into him the door, the lamps, the bowls and his own fire
      // wall sink to about 15 %, so the rose arc and his ribs are the only light in the world; at the shut even that goes;
      // under "Your dawn." the door and the lamps come back slowly. Only the lights' uniforms change, no new draws.
      // (A habit of his: as he drinks the sword's flame in taking 4 the lamps sink to about half, then come back.)
      const drinking = king?.state === 'catch' && (run.story.taking === 'dawn' || run.story.taking === 'fire') ? run.tick - run.story.takeAt + frame.mix : -1;
      if (drinking >= 0) {
        const D = TAKINGS.dawn, F = TAKINGS.fire;
        // (After the snap almost all of it goes: the ember in the stump is the only light near the blade.)
        const k = run.story.taking === 'fire' ? 1 - .5 * smoothstep(F.river, F.snap, drinking) - .4 * smoothstep(F.snap, F.snap + 20, drinking) + .9 * smoothstep(F.again, F.out + 20, drinking)
          : 1 - .85 * smoothstep(D.open, D.open + 18, drinking) - .15 * smoothstep(D.shut - 4, D.shut + 4, drinking) + smoothstep(D.line, D.line + 60, drinking);
        const keep = Math.min(1, Math.max(.0, k));
        for (let i = 0; i < LAMPS; i++) lamps.uLamps.value[i].w *= keep;
        lamps.uDoorLight.value *= keep;
        halo.uniforms.uPower.value *= keep;
        lamps.uFires.value = keep;
        carve.value *= keep;
        wall.forEach(f => { f.uniforms.uPower.value *= keep; });
        drinkBase ??= life.slice();
        for (let i = 0; i < life.length; i++) set(i, drinkBase[i] * keep);
        if (moved) fires.changed();
      } else if (drinkBase) {
        for (let i = 0; i < life.length; i++) set(i, drinkBase[i]);
        drinkBase = null;
        if (moved) fires.changed();
      }
      // The door's own face: dark while he waits in it (only his eyes and ribs burn), else as bright as its light.
      portal.material.uniforms.uDoor.value = waiting ? .025 : lamps.uDoorLight.value;
      const watch = portal.material.uniforms.uWatch;
      watch.value = waiting && !scene.dark ? 1 : Math.max(0, watch.value - frame.dt * 2.5);
    }
  };
}



/**
 * A beacon's beam as the square sees it: a far light rising from behind the rock. A thin bright core with soft edges
 * inside a wide faint halo, fading out as it climbs; at its foot a broad glow in the haze, which the rock in front
 * partly hides, so its source reads as behind it. One billboard turned to the eye (as makeShaft), the same uniforms
 * (uPower, uSize), so nothing else changes; its width in metres, so far away it is thin.
 */
function makeBeacon(color, width, tall, uTime) {
  const uniforms = { uPower: { value: 0 }, uColor: { value: new THREE.Color(color) }, uTime, uSize: { value: new THREE.Vector2(width, tall) } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), new THREE.ShaderMaterial({
    ...glowing, uniforms, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; uniform vec2 uSize; void main() { vUv = uv; vec3 p = (modelMatrix * vec4(0., 0., 0., 1.)).xyz; vec3 e = cameraPosition - p; vec3 s = normalize(vec3(e.z, 0., -e.x)); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * position.x * uSize.x + vec3(0., position.y * uSize.y - 12., 0.), 1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uPower; uniform vec3 uColor; uniform float uTime; uniform vec2 uSize;
void main() {
  float xm = abs(vUv.x - .5) * uSize.x, ym = vUv.y * uSize.y;            // metres from the axis, metres up from 12 m below the fire
  float up = smoothstep(4., 16., ym) * pow(max(1. - vUv.y, 0.), 1.8);    // fades in above its foot, out as it climbs
  // The core never thinner than 1.5 px on any screen (far away, on a phone), so it never breaks into a dotted hairline.
  float px = fwidth(xm), cw = max(.55, 1.5 * px);
  float core = exp(-xm * xm / (cw * cw)) * (.55 / cw) * (.7 + .3 * sin(uTime * 1.3 + ym * .05)), halo = exp(-xm * xm / 12.) * .14;
  float foot = exp(-xm * xm / 60.) * exp(-abs(ym - 22.) / 14.) * .5 * smoothstep(0., 8., ym);       // the haze lit round its source, up over the rock's edge
  float k = ((core + halo) * up + foot) * (1. - smoothstep(.6, .95, xm / (uSize.x * .5)));      // zero before the quad's edge
  gl_FragColor = vec4(uColor * k * uPower * .6, 0.);
}`
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return { mesh, uniforms };
}
