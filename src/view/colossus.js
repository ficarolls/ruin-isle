// Rigid stone pieces on the guardian's own rig. The rules own travel, strikes and phase changes.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smoothstep } from '../geometry.js';
import { END, insideSquare, lyingBody, PARTS, PIECE_NAMES } from '../colossus.js';
import { GAIT } from '../levels/vigil/gait.js';
import { GUARDIAN } from '../levels/vigil/land.js';
import { stone, NOISE, shared } from './light.js';
import { makeChunkSet, makeGuardianChunks, rubbleRestSpot } from './guardian-chunks.js';
import { braceKneePoint, finishPose, headRest, setBrow, setFallenHead, setHeadRest, spearCatchPoint } from './stages/vigil/scene.js';

const GOLD = [2.6, 1.5, .45], VIOLET = [.55, .22, 1.9];
const vec = (...xyz) => new THREE.Vector3(...xyz);
const sides = ['Left', 'Right'];
const progress = (a, b, t) => smoothstep(a, b, t);
const turn = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const MANTLE = 4, LEFT_ARM = new Set([7, 8, 9]), RIGHT_ARM = new Set([10, 11, 12]), PIECES = 27;
export const WAKE_SWAP = 134, WAKE_BURST = 168;
// The swap: the cracks flare and the seated statue's shell bursts off at WAKE_SWAP (stages/vigil); under the flash and the
// dust the moving body stands in the statue's place, its head and hands on the bowl where the statue had them, until
// WAKE_RELEASE; then the bowl falls from his hands and he goes over into his crouch by WAKE_SETTLE, the near hand on the
// coping.
export const WAKE_RELEASE = 152, WAKE_SETTLE = 164;
// Under a broken plate the raw core is a hand narrower than the plate on each side (metres), as long as most of it.
export const CORE_HAND = .22;
export function coreSize(size, scale) {
  const narrow = (n, s) => Math.max(n * .35, n - 2 * CORE_HAND / s);
  return { x: narrow(size.x, scale.x), y: size.y * .9, z: narrow(size.z, scale.z) };
}
// Neighbouring parts: when both are broken nothing is left between them but floating stones held in a chain of light.
export const HELD = [['shin_l', 'thigh_l'], ['shin_r', 'thigh_r'], ['forearm_l', 'shoulder_l'], ['forearm_r', 'shoulder_r'],
  ['shoulder_l', 'chest'], ['shoulder_r', 'chest'], ['chest', 'head']];
export function heldJoints(story) {
  const parts = story.parts ?? {}, gone = name => parts[name]?.stage === 'broken';
  const lost = name => story.armLost && /^(forearm|shoulder)_/.test(name) && name.endsWith(story.armSide ?? 'l');
  return HELD.filter(([a, b]) => gone(a) && gone(b) && !lost(a) && !lost(b));
}
// A heartbeat, 0 to 1: two beats close together, then rest (period about .95 s).
export const heartbeat = t => {
  const p = (t / 57) % 1;
  return Math.exp(-(((p - .04) * 16) ** 2)) + .65 * Math.exp(-(((p - .22) * 16) ** 2));
};
const WAKE_HAND = 160;
// Down on one knee (downed) two places of him speak: the shin he broke last and his eyes. Up over .6 s, then held; they
// settle back over the second he rises in.
export const downedLight = (e, t = e.stateTick) => e.state === 'downed' ? progress(0, 36, t) : e.state === 'rising' ? 1 - progress(0, 60, t) : 0;
// The two eye sockets in the Head bone's space, and the halos' places a little in front of them.
export const EYE_HALO = .13;
const EYES = [vec(-.985, .713, .007), vec(-.923, .713, -.343)], EYE_HALOS = [vec(-1.071, .728, -.008), vec(-1.009, .728, -.359)];
const MAP_FADE = .6;
// The whole statue (one skinned body, tools: .local/whole): the sculpt's carving as it was measured on the full sculpt
// (vCav: > 0 crack floors and creases, < 0 worn ridges), hairline cracks and a grain fixed on the stone, chipped edges
// as a bump. The facets are in the mesh (its normals are split at 32 degrees).
const WHOLE_STONE = /* glsl */`
vec3 wp = vGuardianLocal * uLocalMetres;
// vStone.b marks a break's faces here, not carvings: take back the warm paint STONE lays on it (and STATUE's 1.12).
if (vStone.b > 0.) diffuseColor.rgb = (diffuseColor.rgb - 1.12 * vec3(.56, .364, .182) * vStone.b * .45) / (1. - vStone.b * .45);
// Mid-grey stone of the kneeling statues' family, a little cooler and older: a step darker than they are, clearly
// lighter than the night. uWhole: 0 the kneeling statue's look he is swapped in with at the wake, 1 his own.
diffuseColor.rgb *= mix(vec3(1.), vec3(.66, .69, .76), uWhole);
// The sculpt's carving: its creases dark, its deepest cracks (long, following the sculpt) nearly black; worn ridges
// paler. Lighter cracks come with damage.
diffuseColor.rgb *= mix(1., .45, smoothstep(.1, .6, vCav) * (.5 + .5 * uWhole)) * (1. + .25 * uWhole * smoothstep(.15, .8, -vCav));
diffuseColor.rgb *= 1. - .6 * uWhole * smoothstep(.55, .9, vCav);
float near = 1. - smoothstep(16., 42., length(cameraPosition - vAt));
float hair = 0.;
// A break's faces (vStone.b): the same stone with warm light deep in it, never the violet of his power. uBreakWarm:
// where a great break is (body space) and its time: 0-1 the warning, light running in to it; 1-2 the light in the
// fresh break dying down.
glow -= vec3(.48, .15, 1.35) * vStone.b * uGuardian.x * alive;
// Struck places: a web of cracks round each, as wide as the blows there were many, a little of his light in them.
for (int i = 0; i < 6; i++) {
  vec4 sc = uScars[i];
  if (sc.w <= 0.) continue;
  vec3 sq = (vGuardianLocal - sc.xyz) * uLocalMetres;
  float sd = length(sq), sr = .35 + 1.15 * sc.w;
  if (sd > sr) continue;
  float web = vnoise(sq.xy * 2.4 + sq.z * 1.3 + float(i) * 7.) + .45 * vnoise(sq.zy * 5.2 + sq.x * 2.);
  float sl = (1. - smoothstep(.012, .04, abs(web - .7))) * (1. - smoothstep(sr * .55, sr, sd));
  diffuseColor.rgb *= 1. - .6 * sl;
  glow += vec3(.75, .28, 1.3) * sl * (.25 + .5 * sc.w) * min(1., uGuardian.x + .3);
}
// A great break: uBreakWarm.x its code, .y the warning (0-1): light comes up in the cracks of the stone about to go.
// Its faces after are plain fresh stone, a little lighter than the weathered skin: only once that break has happened
// (uBrokenBits, a bit a break code). Before it the stone that will break is his own weathered skin, not a pale patch.
// (a piece that came off, vBreak < 0, is fresh stone)
diffuseColor.rgb *= 1. + .3 * vStone.b * (vBreak < -.5 ? 1. : mod(floor(uBrokenBits / exp2(floor(vBreak + .5))), 2.));
if (uBreakWarm.y > 0. && abs(vBreak - uBreakWarm.x) < .5) {
  vec3 bq = vGuardianLocal * uLocalMetres;
  float bweb = vnoise(bq.xy * 1.6 + bq.z) + .45 * vnoise(bq.zy * 4.1 + bq.x * 1.3);
  float bline = 1. - smoothstep(.015, .05 + .05 * uBreakWarm.y, abs(bweb - .7));
  diffuseColor.rgb *= 1. - .5 * bline * uBreakWarm.y;
  glow += vec3(1.5, .62, .16) * bline * uBreakWarm.y * uBreakWarm.y * 1.4;
}
float bumpH = .02 * (vnoise(wp.xy * 2.1) + vnoise(wp.zy * 2.1 + 4.)) + .008 * (vnoise(wp.xz * 8.) + vnoise(wp.yx * 8. + 2.))
  - .012 * hair - .02 * smoothstep(.2, .9, vCav) * vnoise(wp.yz * 3.3 + 1.);
vec3 bsx = dFdx(vAt), bsy = dFdy(vAt), br1 = cross(bsy, n), br2 = cross(n, bsx);
float bdet = dot(bsx, br1);
n = normalize(abs(bdet) * n - sign(bdet) * (dFdx(bumpH) * br1 + dFdy(bumpH) * br2) * near);
// Carved planes: the faces turned from the moon go a good step darker, so each facet reads as a cut plane at fight
// distance (the night's fill alone leaves him even and soft).
diffuseColor.rgb *= mix(1., mix(.74, 1.15, smoothstep(-.5, .7, dot(n, uSun))), uWhole);
// Under the cape, the belt, the arms and the skirt: what faces down is in their shadow.
diffuseColor.rgb *= mix(1., mix(.8, 1., smoothstep(-.75, .1, n.y)), uWhole);
`;
// The night paints the square's stone rose; the statue keeps the film's cool grey: his own light and the bowls' (not his
// eyes, cracks and veins) keep their brightness and lose most of their rose; a little of the bowls' warmth stays.
const WHOLE_GRADE = /* glsl */`
vec3 stoneLight = outgoingLight - glow;
float stoneLuma = dot(stoneLight, vec3(.3, .55, .15));
// A firmer value curve about the mid tone: lit planes stay up, the turned ones and the hollows go down.
// (never crushed: his side away from the moon stays stone, not a black cut-out)
float firm = stoneLuma * (.75 + .25 * smoothstep(.02, .2, stoneLuma));
outgoingLight = mix(outgoingLight, mix(firm * vec3(.8, .96, 1.15), stoneLight * firm / max(stoneLuma, 1e-4), .15) + glow, uWhole);
// The moon side cool, and a thin cool rim where he turns from the eye against the sky.
float moonSide = smoothstep(0., .6, dot(n, uSun));
outgoingLight *= mix(vec3(1.), mix(vec3(1.), vec3(.9, .98, 1.12), moonSide), uWhole);
float rimEdge = pow(1. - max(dot(n, v), 0.), 3.) * smoothstep(-.3, .5, dot(n, uSun) + .25);
outgoingLight += vec3(.08, .12, .22) * rimEdge * uWhole;
// A soft cool fill on the side the moon does not reach: stone, never a black cut-out. (The bowls' and lanterns' warm
// light comes after this, strongest on his feet and legs.)
outgoingLight += diffuseColor.rgb * vec3(.06, .065, .09) * (1. - moonSide) * uWhole;
#ifdef FLOOR_LIGHT
// Lying on the stone (the end), what faces down takes the floor's light: the cape under him is stone, never a black hole.
outgoingLight += diffuseColor.rgb * vec3(.24, .2, .22) * smoothstep(.1, -.8, n.y) * uFloorLight;
// The end's shot of his face (uFaceFill: the head's middle, strength): a soft cool fill from the moon's side, so the face
// does not lie dark on dark; and the warmth of the Keeper's sword on the cheek as he comes (uFaceWarm: the blade, strength).
float faceNear = 1. - smoothstep(.8, 1.9, distance(vAt, uFaceFill.xyz));
outgoingLight += diffuseColor.rgb * vec3(.2, .24, .36) * uFaceFill.w * faceNear * (.25 + .75 * smoothstep(-.4, .8, dot(n, uSun)));
vec3 toBlade = uFaceWarm.xyz - vAt; float bladeFar = length(toBlade), bladeFall = max(0., 1. - bladeFar / 3.6);
outgoingLight += diffuseColor.rgb * vec3(1.3, .6, .22) * uFaceWarm.w * bladeFall * bladeFall * clamp((dot(n, toBlade / max(bladeFar, .001)) + .15) / 1.15, 0., 1.);
#endif
// The storm's violet comes after this: give most of it back as grey light now, so it lifts him without staining him.
vec3 stormTint = diffuseColor.rgb * uStormColor * (uStorm * (.3 + .7 * max(n.y, 0.)));
outgoingLight += (dot(stormTint, vec3(.3, .55, .15)) * vec3(.8, 1., 1.12) - stormTint * .8) * uWhole;
`;
// The same stone for what comes off him at the wake (stages/vigil: the robe's slabs): his tone and planes, his grade.
export const WAKE_TONE = /* glsl */`
diffuseColor.rgb *= mix(vec3(1.), vec3(.33, .62, .72), uWhole);
diffuseColor.rgb *= mix(1., mix(.3, 1.2, smoothstep(-.5, .7, dot(n, uSun))), uWhole);
`;
export const WAKE_GRADE = WHOLE_GRADE;
const mapHead = 'uniform sampler2D uOcclusion; uniform float uMapWeight;\n';
// A rigid piece between the eye and the Keeper is cut away only in a window round him (uKeeperSight: his middle and the
// window's radius in metres at his distance, soft at its rim), not as a whole: the giant stays solid, the Keeper is seen.
const pieceDither = `if (uHiddenPieces[int(clamp(floor(vStone.a * 32. + .5), 0., 26.))] > .5) {
  vec3 toKeeper = uKeeperSight.xyz - cameraPosition, toHere = vAt - cameraPosition;
  float far = length(toKeeper), along = max(dot(toHere, toKeeper) / far, .01);
  float off = length(toHere - toKeeper / far * along) * far / along;
  if (hash1(floor(gl_FragCoord.xy)) > 1. - .75 * (1. - smoothstep(uKeeperSight.w * .7, uKeeperSight.w * 1.25, off))) discard;
}`;

// The end's gold: a network of fine branching veins in the body's own space, so it stays on the stone as he moves and
// carries over onto the chunks he breaks into. It runs out from the wound (uWound, body space) as far as uGoldReach
// metres; the thick veins first, the fine ones that branch off them a little behind; the front burns paler.
const GOLD_VEINS = /* glsl */`
// uLocalMetres: metres in one unit of the body's own space (its bind pose, as the skinned mesh stores it).
uniform float uGold, uGoldReach, uLocalMetres; uniform vec3 uWound;
vec3 goldHash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
// Distance to the nearest cell wall of a 3D Voronoi pattern, in cell units, and the cell's own random number.
vec2 goldEdge(vec3 p) {
  vec3 i = floor(p), f = fract(p), m1 = vec3(0.), m2 = vec3(0.); float d1 = 9., d2 = 9.;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 o = vec3(float(x), float(y), float(z)), r = o + goldHash(i + o) * .8 + .1 - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; m2 = m1; d1 = d; m1 = r; } else if (d < d2) { d2 = d; m2 = r; }
  }
  return vec2(dot(.5 * (m1 + m2), normalize(m2 - m1)), goldHash(i + floor(m1 + f)).x);
}
// A line of half width w (metres) round a distance field e, held to about a pixel's width (px, metres) and faded when
// thinner. The caller measures px (fwidth only exists in the fragment shader; this code is in both).
float goldLine(float e, float w, float px) {
  float hw = max(w, px * .6);
  return (1. - smoothstep(hw - px * .5, hw + px * .5, e)) * min(1., w / (px * .6));
}
// p: the point in metres in a space that moves with the stone; far: its distance from the wound.
vec3 goldNet(vec3 p, float far, float px) {
  // A slow warp makes the cell walls wander like cracks in stone rather than facets.
  vec3 q = p + .16 * vec3(sin(p.y * 3.1 + p.z * 1.7), sin(p.z * 2.7 + p.x * 2.3), sin(p.x * 2.9 + p.y * 1.9));
  vec2 big = goldEdge(q * .85), fine = goldEdge(q * 2.4 + 7.3);
  float eBig = abs(big.x) / .85, eFine = abs(fine.x) / 2.4;
  // The front is ragged: each cell lights a little early or late.
  float front = far + (big.y - .5) * .8;
  float thin = smoothstep(0., 5., far);
  float lit = smoothstep(uGoldReach + .05, uGoldReach - .4, front);
  float litFine = smoothstep(uGoldReach - .4, uGoldReach - 1.3, front + (fine.y - .5) * .6);
  float hot = exp(-pow((front - uGoldReach + .2) * 3.2, 2.)) * step(.02, uGoldReach);
  // Fine veins branch from the thick ones: they show only close to a thick vein, and only in some cells.
  float branch = (1. - smoothstep(.05, .45, eBig)) * step(.45, fine.y);
  float line = goldLine(eBig, mix(.013, .005, thin), px) * lit + goldLine(eFine, .0045, px) * litFine * branch * .75;
  float halo = exp(-eBig * 60.) * lit * .22 * (1. - .6 * thin);
  vec3 gold = vec3(2.3, 1.2, .32), white = vec3(3.2, 2.5, 1.4);
  return uGold * (mix(gold, white, hot) * line * (1. + 1.2 * hot) + vec3(1., .4, .07) * halo * (1. + hot));
}
// His eyes, in the body's own space: violet light in the two sockets, the last of it to go out. The gold keeps off them.
uniform vec3 uEyeL, uEyeR; uniform float uEyeGlow;
float eyeFar(vec3 local) { return min(distance(local, uEyeL), distance(local, uEyeR)) * uLocalMetres; }
vec3 eyeLight(float far) {
  return mix(vec3(.9, .28, 2.6), vec3(2.4, 1.7, 3.4), 1. - smoothstep(.0, .07, far)) * uEyeGlow * (1. - smoothstep(.05, .15, far));
}
vec3 goldVeins(vec3 local, float px) {
  if (uGold <= 0.) return vec3(0.);
  return goldNet(local * uLocalMetres, distance(local, uWound) * uLocalMetres, px);
}
`;
export const guardianLight = {
  head: 'varying vec3 vGuardianLocal; uniform vec4 uGuardian, uBrow, uStrikeAt, uKeeperSight; uniform float uHiddenPieces[27], uPieceDamage[27], uStruckPiece;\n' + GOLD_VEINS,
  albedo: /* glsl */`
${pieceDither}
diffuseColor.rgb *= mix(.65, 1., smoothstep(.35, 1., vStone.r));
float alive = smoothstep(uGuardian.z - .3, uGuardian.z + .3, vAt.y);
glow = vec3(.48, .15, 1.35) * vStone.b * uGuardian.x * alive;
float eyes = eyeFar(vGuardianLocal);
diffuseColor.rgb *= 1. - .6 * min(1., uEyeGlow) * (1. - smoothstep(.1, .24, eyes));
glow += eyeLight(eyes);
vec3 veins = goldVeins(vGuardianLocal, length(fwidth(vAt)) * .7) * smoothstep(.14, .3, eyes);
diffuseColor.rgb *= 1. - .55 * min(1., dot(veins, vec3(.3)));
glow += veins;
float plateDamage = uPieceDamage[int(clamp(floor(vStone.a * 32. + .5), 0., 26.))];
float seam = sin(dot(vGuardianLocal, vec3(7., 4., 5.)) + sin(vGuardianLocal.y * 10.) * .7);
float branch = sin(dot(vGuardianLocal, vec3(-5., 6., 3.)) + sin(vGuardianLocal.z * 8.) * .6);
float fracture = max((1. - smoothstep(.035, .14, abs(seam))) * smoothstep(-.65, -.15, branch),
  (1. - smoothstep(.035, .14, abs(branch))) * (1. - smoothstep(.1, .6, abs(seam))));
diffuseColor.rgb *= 1. - .75 * fracture * plateDamage;
glow += vec3(.5, .12, 1.4) * fracture * plateDamage * uGuardian.x * alive;
if (abs(floor(vStone.a * 32. + .5) - uStruckPiece) < .5) {
  float lit = (1. - smoothstep(.12, .85, distance(vAt, uStrikeAt.xyz))) * uStrikeAt.w;
  glow += vec3(1.5, .72, .18) * lit * max(fracture, vStone.b);
}
diffuseColor.rgb *= mix(1., .58, smoothstep(1., 2., uGuardian.w));
`,
  maps: /* glsl */`
#ifdef USE_NORMALMAP
n = normalize(mix(normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz), n, .45));
ao *= mix(1., .55 + .45 * texture2D(uOcclusion, vNormalMapUv).r, uMapWeight);
#endif
`
};

// Decoded off the main thread (an image element decodes at its first upload, in a frame of play), as data: no flip
// (the maps are laid out for glTF), no premultiplied alpha, no colour conversion.
function loadBitmap(path) {
  if (typeof createImageBitmap !== 'function') return new THREE.TextureLoader().loadAsync(path);
  const loader = new THREE.ImageBitmapLoader();
  loader.setOptions({ imageOrientation: 'from-image', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  return loader.loadAsync(path).then(bitmap => new THREE.Texture(bitmap));
}

/** The guardian's normal and occlusion maps for the device, or null when either fails. */
export async function loadMaps(phone, load = loadBitmap) {
  const names = phone ? ['normal-512', 'occlusion-256'] : ['normal', 'occlusion'];
  const [normal, occlusion] = await Promise.all(names.map(kind => load(`./colossus-${kind}.jpg`).catch(() => null)));
  if (!normal || !occlusion) {
    disposeMaps({ normal, occlusion });
    return null;
  }
  for (const map of [normal, occlusion]) {
    map.flipY = false; map.colorSpace = THREE.NoColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.needsUpdate = true;
  }
  return { normal, occlusion };
}

export function disposeMaps(maps) {
  for (const map of [maps?.normal, maps?.occlusion]) { map?.dispose(); map?.image?.close?.(); }
}

/**
 * A thick slab of plain chiselled stone standing for a skin of the body (points: that skin in metres, n: its outward
 * side). Its outside follows the skin, smoothed to a few flat facets; it is `thick` deep; its outline is a few big
 * straight steps; every face is flat. Returns the geometry about its middle, the middle, the points it may rest on
 * (hull), its flat axis (to lie on) and its outline (where the dust of its break comes out).
 */
function slabFrom(points, n, { thick, seed, colour, metres, nu = 6, nv = 5 }) {
  const centre = points.reduce((sum, p) => sum.add(p), vec()).divideScalar(points.length);
  let u = vec(0, 1, 0).cross(n);
  if (u.lengthSq() < .09) u = vec(0, 0, 1).cross(n);
  u.normalize();
  const w = n.clone().cross(u).normalize();
  const local = points.map(p => p.clone().sub(centre)), U = local.map(p => p.dot(u)), W = local.map(p => p.dot(w)), N = local.map(p => p.dot(n));
  const share = (list, f) => { const sorted = [...list].sort((x, y) => x - y); return sorted[Math.min(sorted.length - 1, Math.floor(f * sorted.length))]; };
  const u0 = share(U, .06), u1 = share(U, .94), w0 = share(W, .06), w1 = share(W, .94);
  // The outside: over a coarse grid the skin's outer height near each node, holes filled, smoothed twice.
  const gu = 5, gw = 4, R = Math.max((u1 - u0) / gu, (w1 - w0) / gw) * 1.2;
  let H = [];
  for (let j = 0; j <= gw; j++) for (let i = 0; i <= gu; i++) {
    const cu = u0 + (u1 - u0) * i / gu, cw = w0 + (w1 - w0) * j / gw, near = [];
    for (let m = 0; m < U.length; m++) if (Math.hypot(U[m] - cu, W[m] - cw) < R) near.push(N[m]);
    H.push(near.length ? share(near, .8) : NaN);
  }
  const at = (h, i, j) => h[THREE.MathUtils.clamp(j, 0, gw) * (gu + 1) + THREE.MathUtils.clamp(i, 0, gu)];
  for (let pass = 0; pass < 8 && H.some(Number.isNaN); pass++) H = H.map((h, x) => {
    if (!Number.isNaN(h)) return h;
    const i = x % (gu + 1), j = Math.floor(x / (gu + 1)), around = [at(H, i - 1, j), at(H, i + 1, j), at(H, i, j - 1), at(H, i, j + 1)].filter(v => !Number.isNaN(v));
    return around.length ? around.reduce((s, v) => s + v, 0) / around.length : NaN;
  });
  H = H.map(h => Number.isNaN(h) ? 0 : h);
  for (let pass = 0; pass < 2; pass++) H = H.map((h, x) => {
    const i = x % (gu + 1), j = Math.floor(x / (gu + 1));
    return (h * 4 + at(H, i - 1, j) + at(H, i + 1, j) + at(H, i, j - 1) + at(H, i, j + 1)) / 8;
  });
  const height = (cu, cw) => {
    const fu = THREE.MathUtils.clamp((cu - u0) / (u1 - u0), 0, 1) * gu, fw = THREE.MathUtils.clamp((cw - w0) / (w1 - w0), 0, 1) * gw;
    const i = Math.min(gu - 1, Math.floor(fu)), j = Math.min(gw - 1, Math.floor(fw)), a = fu - i, b = fw - j;
    return (at(H, i, j) * (1 - a) + at(H, i + 1, j) * a) * (1 - b) + (at(H, i, j + 1) * (1 - a) + at(H, i + 1, j + 1) * a) * b;
  };
  // The outline: each side broken in two or three big straight steps, never a torn edge.
  const jag = (x, s) => .5 + .5 * Math.sin(x * 2.3 + s) * Math.sin(x * 1.1 + s * 3.1);
  const step = (x, s, levels) => Math.round(jag(x, s) * levels) / levels;
  const left = t => u0 + (u1 - u0) * .07 * step(t * 2.4, seed, 2), right = t => u1 - (u1 - u0) * .07 * step(t * 2.4, seed + 5, 2);
  const low = s => w0 + (w1 - w0) * .08 * step(s * 2.7, seed + 2, 2), high = s => w1 - (w1 - w0) * .08 * step(s * 2.7, seed + 7, 2);
  const point = (s, t, inner) => {
    const cu = THREE.MathUtils.lerp(left(t), right(t), s), cw = THREE.MathUtils.lerp(low(s), high(s), t);
    return vec().addScaledVector(u, cu).addScaledVector(w, cw).addScaledVector(n, height(cu, cw) + .02 - (inner ? thick : 0));
  };
  const corners = [], tags = [], quad = (p, q, r, t, face) => { corners.push(p, q, r, p, r, t); for (let i = 0; i < 6; i++) tags.push(face); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const s0 = i / nu, s1 = (i + 1) / nu, t0 = j / nv, t1 = (j + 1) / nv;
    quad(point(s0, t0, 0), point(s1, t0, 0), point(s1, t1, 0), point(s0, t1, 0), 0);
    quad(point(s1, t0, 1), point(s0, t0, 1), point(s0, t1, 1), point(s1, t1, 1), 1);
  }
  for (let i = 0; i < nu; i++) {
    const s0 = i / nu, s1 = (i + 1) / nu;
    quad(point(s0, 1, 0), point(s1, 1, 0), point(s1, 1, 1), point(s0, 1, 1), 1);
    quad(point(s1, 0, 0), point(s0, 0, 0), point(s0, 0, 1), point(s1, 0, 1), 1);
  }
  for (let j = 0; j < nv; j++) {
    const t0 = j / nv, t1 = (j + 1) / nv;
    quad(point(0, t1, 0), point(0, t1, 1), point(0, t0, 1), point(0, t0, 0), 1);
    quad(point(1, t0, 0), point(1, t0, 1), point(1, t1, 1), point(1, t1, 0), 1);
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(corners);
  geometry.computeVertexNormals();
  geometry.setAttribute('aRest', new THREE.Float32BufferAttribute(corners.flatMap(p => [(p.x + centre.x) / metres, (p.y + centre.y) / metres, (p.z + centre.z) / metres]), 3));
  // The skin's own stone outside; the break faces the same stone, fresh (vStone.b), never black.
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(tags.flatMap(face => face ? [Math.max(.7, colour[0]), colour[1], .5, colour[3]] : colour), 4));
  geometry.setAttribute('_cav', new THREE.Float32BufferAttribute(tags.map(face => face ? .5 : .55), 1));
  geometry.computeBoundingBox();
  const hull = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) hull.push(point(i / nu, j / nv, 0), point(i / nu, j / nv, 1));
  const edge = [];
  for (let i = 0; i < 8; i++) edge.push(point(i / 7, 0, 0), point(i / 7, 1, 0));
  for (let j = 1; j < 5; j++) edge.push(point(0, j / 5, 0), point(1, j / 5, 0));
  return { geometry, centre, hull, flat: n.clone(), edge };
}

export function makeColossus(source, guardian = GUARDIAN, effects) {
  const group = new THREE.Group(), model = clone(source.scene.getObjectByName('guardian_rig'));
  group.add(model);
  const bones = {};
  model.traverse(o => { if (o.isBone) bones[o.name.replace(/^mixamorig[:]?/, '')] = o; });
  const joints = Object.values(bones);
  const save = () => joints.map(b => [b.position.clone(), b.quaternion.clone()]);
  const pose = (a, b = a, k = 0) => joints.forEach((joint, i) => {
    joint.position.lerpVectors(a[i][0], b[i][0], k);
    joint.quaternion.copy(a[i][1]).slerp(b[i][1], k);
  });
  const mixer = new THREE.AnimationMixer(model);
  function clip(name) {
    mixer.stopAllAction();
    mixer.clipAction(source.animations.find(c => c.name === name)).play();
    mixer.update(0);
    return save();
  }
  const kneel = clip('Kneel'), stand = clip('Stand');
  mixer.stopAllAction();
  pose(kneel);
  group.updateMatrixWorld(true);
  pose(stand);
  group.updateMatrixWorld(true);
  const body = model.getObjectByName('guardian_body');
  // One skinned statue instead of the 27 rigid plates: no plate leaves him in a fight (the rules' breaks show as
  // cracks), and the end's pieces still come from the plates' places (_piece: the plate each point lies in).
  const whole = !!body.geometry.getAttribute('_cav');
  // The sculpt's fist is smaller than the plates' (whose arms tools/guardian_anim.py lengthened): the wrist goes lower by
  // this much (metres) so the fist still lands on the coping at the wake.
  const WAKE_FIST = whole ? .36 : 0;
  const mapUniforms = { uOcclusion: { value: null }, uMapWeight: { value: 0 } };
  const noPowerFire = { value: new THREE.Vector4(0, 0, 0, 0) };
  const uniforms = {
    uFire: noPowerFire, uBrow: { value: new THREE.Vector4() }, uGuardian: { value: new THREE.Vector4(0, 0, -100, 0) },
    uGold: { value: 0 }, uGoldReach: { value: 0 }, uWound: { value: vec() }, uLocalMetres: { value: 1 },
    uEyeL: { value: vec(0, -100, 0) }, uEyeR: { value: vec(0, -100, 0) }, uEyeGlow: { value: 0 }, uHiddenPiece: { value: -1 }, uHiddenPieces: { value: new Float32Array(27) },
    uKeeperSight: { value: new THREE.Vector4(0, -100, 0, 1.4) }, uPieceDamage: { value: new Float32Array(27) },
    uStruckPiece: { value: -1 }, uStrikeAt: { value: new THREE.Vector4() }, uWhole: { value: 1 }, uFloorLight: { value: 0 }, uBreakWarm: { value: new THREE.Vector4(0, -100, 0, 0) }, uBrokenBits: { value: 0 }, uFaceFill: { value: new THREE.Vector4() }, uFaceWarm: { value: new THREE.Vector4() }, uScars: { value: new Float32Array(24) }, ...mapUniforms
  };
  const materialCode = whole
    ? { head: '#define STONE_AT (vGuardianLocal * uLocalMetres)\n#define GIANT_LAMP_SCALE mix(1., mix(1.1, .5, smoothstep(.5, 4., vAt.y)), uWhole)\n#define NO_WORN\n#define FLOOR_LIGHT\nvarying float vCav, vBreak; uniform float uWhole, uFloorLight, uBrokenBits; uniform vec4 uBreakWarm, uScars[6], uFaceFill, uFaceWarm;\n' + guardianLight.head + mapHead, vertexHead: 'attribute float _cav; attribute vec2 _break;\n',
      vertex: 'vGuardianLocal = position; vCav = _cav * 2. - 1.; vBreak = _break.x;', albedo: guardianLight.albedo + WHOLE_STONE, after: WHOLE_GRADE, uniforms }
    : { head: guardianLight.head + mapHead, vertex: 'vGuardianLocal = position;', albedo: guardianLight.albedo + guardianLight.maps, uniforms };
  const skin = guardian.skin?.(uniforms, materialCode) ?? stone({ tint: 0xe4e4f2, moss: 0, key: 'guardian', ...materialCode });
  body.material = skin;
  body.castShadow = true; body.receiveShadow = false; body.frustumCulled = false;
  body.geometry = body.geometry.clone();
  const geometry = body.geometry, piece = geometry.getAttribute('_piece'), original = geometry.index.array.slice();
  let chunks = null;
  // The rigid pieces do not deform. Cache the bounds in their joint's space once.
  const bounds = new Map(), vertex = vec(), weights = geometry.attributes.skinIndex;
  // A piece of the whole body bends at its joints: it is measured in the bone that holds most of it (the first weight
  // is the largest).
  const pieceBone = new Map();
  if (whole) {
    const votes = new Map();
    for (let i = 0; i < piece.count; i++) {
      const id = piece.getX(i), b = weights.getX(i), tally = votes.get(id) ?? new Map();
      tally.set(b, (tally.get(b) ?? 0) + 1); votes.set(id, tally);
    }
    for (const [id, tally] of votes) pieceBone.set(id, body.skeleton.bones[[...tally].sort((a, b) => b[1] - a[1])[0][0]]);
  }
  for (let i = 0; i < piece.count; i++) {
    const id = piece.getX(i), bone = pieceBone.get(id) ?? body.skeleton.bones[weights.getX(i)];
    if (!bounds.has(id)) bounds.set(id, { bone, box: new THREE.Box3() });
    vertex.fromBufferAttribute(geometry.attributes.position, i);
    body.localToWorld(body.applyBoneTransform(i, vertex));
    bounds.get(id).box.expandByPoint(bone.worldToLocal(vertex));
  }
  // The body's own space: from a rigid piece's bone space at the bind pose, and its size in metres.
  const bindInverse = body.bindMatrix.clone().invert();
  const toBody = id => {
    const bone = bounds.get(id)?.bone, i = body.skeleton.bones.indexOf(bone);
    return i < 0 ? null : bindInverse.clone().multiply(body.skeleton.boneInverses[i].clone().invert());
  };
  {
    const spine = body.skeleton.bones.findIndex(b => b === bones.Spine2), probe = new THREE.Matrix4();
    probe.multiplyMatrices(body.skeleton.bones[spine].matrixWorld, body.skeleton.boneInverses[spine]).multiply(body.bindMatrix);
    group.updateMatrixWorld(true);
    uniforms.uLocalMetres.value = probe.getMaxScaleOnAxis() / group.getWorldScale(vec()).x;
    // The wound: the middle of the chest plate, where the blow opened the core.
    const chest = bounds.get(1);
    if (chest) uniforms.uWound.value.copy(chest.box.getCenter(vec())).applyMatrix4(toBody(1));
    // The eyes: the middles of the two sockets on the face, in the Head bone's space (measured on guardian-body.glb),
    // into the body's own space for the skin; the halo stands a hand in front of each.
    const head = body.skeleton.bones.indexOf(bones.Head);
    if (head >= 0) {
      const toHead = bindInverse.clone().multiply(body.skeleton.boneInverses[head].clone().invert());
      uniforms.uEyeL.value.copy(EYES[0]).applyMatrix4(toHead);
      uniforms.uEyeR.value.copy(EYES[1]).applyMatrix4(toHead);
    }
  }
  const sight = new THREE.Ray(), hit = vec(), eye = vec(), keeper = vec();
  // The back mantle hangs from the shoulders on a spring of its own: a bone the view adds under the chest, so the
  // slab answers the body's sway and each step's jolt a few frames late. Still one rigid piece on one bone.
  // How far (radians) the back slab may swing off the chest: past it its single-sided shell would show a gap.
  const MANTLE_BACK = 4, CAPE_LIFT = .05, capeQ = new THREE.Quaternion();
  // The whole body has the spring in its skin (the joint mantle_back_spring, weighted down the cape, nothing at its
  // edges): the cape bends late instead of a slab swinging.
  const capeBone = bones.mantle_back_spring ?? new THREE.Bone();
  let capeReady = false, capeSwing = 0, capeHips = null;
  {
    const chest = bones.Spine2, box = bounds.get(MANTLE_BACK)?.box;
    if (box && chest && !whole) {
      const pivot = box.getCenter(vec());
      pivot.y = box.max.y;
      capeBone.name = 'mantle_back_spring';
      capeBone.position.copy(pivot);
      chest.add(capeBone);
      const skeleton = body.skeleton, at = skeleton.bones.indexOf(chest);
      const inverse = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z).multiply(skeleton.boneInverses[at]);
      body.bind(new THREE.Skeleton([...skeleton.bones, capeBone], [...skeleton.boneInverses, inverse]), body.bindMatrix);
      const index = skeleton.bones.length;
      for (let i = 0; i < piece.count; i++) if (piece.getX(i) === MANTLE_BACK) weights.setX(i, index);
      weights.needsUpdate = true;
    }
  }
  function swingCape(dt) {
    if (!capeBone.parent) return;
    const chest = capeBone.parent.getWorldQuaternion(new THREE.Quaternion());
    const hipsY = bones.Hips.getWorldPosition(vec()).y;
    if (!capeReady) { capeQ.copy(chest); capeHips = hipsY; capeSwing = 0; capeReady = true; }
    if (dt > 0) {
      // A drop of the pelvis lifts the slab's hem a little, late; then it follows the chest with a seventh of a second's lag.
      const fall = (hipsY - capeHips) / dt;
      capeHips = hipsY;
      capeSwing += (THREE.MathUtils.clamp(-fall * .02, -CAPE_LIFT * .4, CAPE_LIFT * .4) - capeSwing) * (1 - Math.exp(-dt / .1));
      capeQ.slerp(chest, 1 - Math.exp(-dt / .12));
      // The slab is a shell without thickness: it may lag only so far that no gap opens under it, pulled along the way
      // to the chest, not snapped onto it.
      const behind = capeQ.angleTo(chest);
      if (behind > CAPE_LIFT * .6) capeQ.slerp(chest, 1 - CAPE_LIFT * .6 / behind);
    }
    const local = chest.clone().invert().multiply(capeQ);
    capeBone.quaternion.copy(local).multiply(new THREE.Quaternion().setFromAxisAngle(vec(1, 0, 0), capeSwing));
    capeBone.updateMatrixWorld(true);
  }
  function hideBetween(camera, run, state) {
    uniforms.uHiddenPiece.value = -1;
    const hidden = uniforms.uHiddenPieces.value;
    hidden.fill(0);
    if (!camera || ['wake', 'caught', 'finish'].includes(state)) return;
    // The window round the Keeper: his middle, 1.4 m round it (he is 2.2 m tall).
    uniforms.uKeeperSight.value.set(run.hero.x, run.hero.y + 1.15, run.hero.z, 1.4);
    const target = keeper, from = camera.position;
    let shortest = Infinity;
    function consider(id, node, box) {
      node.worldToLocal(eye.copy(from));
      node.worldToLocal(hit.copy(target));
      sight.set(eye, hit.sub(eye).normalize());
      if (!sight.intersectBox(box, hit)) return;
      const distance = node.localToWorld(hit).distanceTo(from);
      if (distance < from.distanceTo(target)) {
        hidden[id] = 1;
        if (distance < shortest) { shortest = distance; uniforms.uHiddenPiece.value = id; }
      }
    }
    for (const y of [.55, 1.15, 1.8]) {
      target.set(run.hero.x, run.hero.y + y, run.hero.z);
      if (from.distanceTo(group.position) <= 24) for (const [id, { bone, box }] of bounds) {
        if (pieceHidden(id)) continue;
        consider(id, bone, box);
      }
      for (const mesh of [fallenMantle, fallenArm, fallenRightArm]) if (mesh.visible) {
        for (const [id, box] of mesh.userData.pieceBounds) {
          if (mesh.userData.bandMissing && id === (mesh === fallenRightArm ? 11 : 8)) continue;
          consider(id, mesh, box);
        }
      }
      for (const [id, fall] of chunks ? [] : detached) {
        if (!fall.mesh.visible && !settledKey.split(',').includes(String(id))) continue;
        fall.mesh.updateWorldMatrix(true, false);
        consider(id, fall.mesh, fall.mesh.userData.pieceBounds.get(id));
      }
    }
  }
  let pendingHit = null, pendingPart = null, struckBone = null;
  const contact = vec(), nearest = vec(), strikeLocal = vec();
  function lightHit() {
    if (!pendingHit) return;
    let distance = Infinity, struck = -1;
    for (const [id, { bone, box }] of bounds) {
      if (pieceHidden(id)) continue;
      if (pendingPart && !PARTS[pendingPart].pieces.includes(id)) continue;
      bone.worldToLocal(hit.copy(pendingHit));
      box.clampPoint(hit, hit);
      bone.localToWorld(hit);
      const d = hit.distanceToSquared(pendingHit);
      if (d < distance) { distance = d; struck = id; nearest.copy(hit); }
    }
    uniforms.uStruckPiece.value = struck;
    uniforms.uStrikeAt.value.set(nearest.x, nearest.y, nearest.z, 1);
    if (struck >= 0) {
      struckBone = bounds.get(struck).bone;
      struckBone.worldToLocal(strikeLocal.copy(nearest));
      if (whole) scar(struckBone, nearest);
      shiver = 0;
      chips(nearest, 5);
      effects?.sparks(nearest.x, nearest.y, nearest.z, 9, GOLD, 5.5);
    } else {
      struckBone = null;
      uniforms.uStrikeAt.value.set(pendingHit.x, pendingHit.y, pendingHit.z, 1);
      chips(pendingHit, 5);
      effects?.sparks(pendingHit.x, pendingHit.y, pendingHit.z, 9, VIOLET, 5.5);
    }
    pendingHit = pendingPart = null;
  }
  // Where he was struck the stone cracks, and the cracks grow with every blow there (body space; strength 0-1). Six
  // places at most: a new one takes the weakest.
  const scars = uniforms.uScars.value, scarAt = new THREE.Matrix4(), scarPoint = vec();
  let shiver = 1;
  function scar(bone, world) {
    const b = body.skeleton.bones.indexOf(bone);
    scarAt.multiplyMatrices(bone.matrixWorld, body.skeleton.boneInverses[b]).premultiply(body.bindMatrixInverse).multiply(body.bindMatrix).invert();
    body.worldToLocal(scarPoint.copy(world)).applyMatrix4(scarAt);
    let slot = -1, weakest = 0;
    for (let i = 0; i < 6; i++) {
      const d = Math.hypot(scars[i * 4] - scarPoint.x, scars[i * 4 + 1] - scarPoint.y, scars[i * 4 + 2] - scarPoint.z) * uniforms.uLocalMetres.value;
      if (scars[i * 4 + 3] > 0 && d < .9) { slot = i; break; }
      if (slot < 0 || scars[i * 4 + 3] < weakest) { weakest = scars[i * 4 + 3]; slot = i; }
    }
    const grow = scars[slot * 4 + 3] > 0 && Math.hypot(scars[slot * 4] - scarPoint.x, scars[slot * 4 + 1] - scarPoint.y, scars[slot * 4 + 2] - scarPoint.z) * uniforms.uLocalMetres.value < .9;
    if (!grow) scars.set([scarPoint.x, scarPoint.y, scarPoint.z, 0], slot * 4);
    scars[slot * 4 + 3] = Math.min(1, scars[slot * 4 + 3] + (grow ? .2 : .3));
  }
  let mask = -1, broken = 0, shownBroken = -1;
  const breakCode = geometry.getAttribute('_break');
  const pieceHidden = id => (mask & (1 << id)) !== 0;
  const armPieces = story => story.armSide === 'r' ? RIGHT_ARM : LEFT_ARM;
  /** Whether the triangle at `i` of the original index is drawn: not on a hidden plate, and of a great break its own
   *  skin until it breaks, what lies under it after; the falling pieces' inner faces never. */
  function drawnTriangle(i, want = mask) {
    if (want & (1 << piece.getX(original[i]))) return false;
    if (!breakCode) return true;
    const code = breakCode.getX(original[i]);
    return !(code >= 16 || code >= 8 && !(broken & (1 << (code - 8))) || code > 0 && code < 8 && broken & (1 << code));
  }
  function showPieces(story) {
    let want = 0;
    const damage = uniforms.uPieceDamage.value;
    damage.fill(0);
    for (const [name, part] of Object.entries(story.parts ?? {})) for (const id of PARTS[name].pieces) {
      if (whole) continue;
      if (part.stage === 'cracked') damage[id] = 1;
      else if (part.stage === 'broken') want |= 1 << id;
    }
    // The whole statue keeps his shape in the fight: only the end breaks him (the great breaks come in step b).
    if (story.shed && !whole) want |= 1 << MANTLE;
    if (story.armLost && !whole) for (const id of armPieces(story)) want |= 1 << id;
    if (story.collapse?.coreRemoved && !whole) want |= 1 << 1;
    if (!whole) for (const p of story.collapse?.detached ?? []) want |= 1 << p.id;
    if (want === mask && broken === shownBroken) return;
    mask = want; shownBroken = broken;
    let count = 0;
    const target = new original.constructor(original.length);
    for (let i = 0; i < original.length; i += 3) {
      if (!drawnTriangle(i, want)) continue;
      target[count++] = original[i]; target[count++] = original[i + 1]; target[count++] = original[i + 2];
    }
    // Both the main pass and the shadow use the compacted index.
    geometry.setIndex(new THREE.BufferAttribute(target.slice(0, count), 1));
    geometry.setDrawRange(0, count);
  }


  // ---------------------------------------------------------------- the three great breaks (the whole statue)
  // Each happens once: 1 the cape (shed), 2 or 3 a forearm with its bracer (armLost), 4 or 5 a shin (downed). A
  // warning of .4 s runs warm light to the place; then its skin of stone comes away in two or three thick pieces with
  // clean faces (built on the body: tools .local/whole dump_body.py), under it the same stone with warm light in the
  // break. The pieces fall with their weight, bounce once, slide a little, lie still as stone of the place.
  const BREAK_WARNS = { 1: 24, 2: 0, 3: 0, 4: 6, 5: 6 }, KNEE_GIVE = 16, BREAK_CAPE = 1, breaks = new Map(), breakMeshes = [];
  const breakWarm = uniforms.uBreakWarm;
  const chunkCode = { head: materialCode.head, vertexHead: 'attribute vec3 aRest; attribute float _cav;\n',
    vertex: 'vGuardianLocal = aRest; vCav = _cav * 2. - 1.; vBreak = -1.;', albedo: materialCode.albedo, after: materialCode.after, uniforms };
  const pieceSkin = whole ? guardian.skin?.(uniforms, chunkCode) ?? stone({ tint: 0xe4e4f2, moss: 0, key: 'guardian-break', ...chunkCode }) : null;
  // The cape (1) and a shin (4, 5) come off as thick slabs of plain chiselled stone (slabFrom below), never as cut
  // pieces of the skinned body: three shoulder slabs, two shin plates. The forearm (2, 3) stays in the floor where his
  // planted fist broke off: that one is the body's own stone, held still where it was.
  const SLAB_BONE = { 1: 'Spine2', 4: 'LeftLeg', 5: 'RightLeg' }, SLAB_THICK = { 1: .4, 4: .3, 5: .3 };
  if (whole) {
    const pos = geometry.attributes.position, nor = geometry.attributes.normal, col = geometry.attributes.color, cav = geometry.getAttribute('_cav');
    const lists = new Map(), middles = new Map(), skins = new Map();
    for (let t = 0; t < original.length; t += 3) {
      const code = breakCode.getX(original[t]);
      if (!code) continue;
      const k = code % 8, c = breakCode.getY(original[t]);
      if (code < 8) {
        const m = middles.get(k) ?? { sum: vec(), n: 0 };
        for (let j = 0; j < 3; j++) { m.sum.add(vertex.fromBufferAttribute(pos, original[t + j])); m.n++; }
        middles.set(k, m);
        if (SLAB_BONE[k]) {
          const key = k * 8 + c;
          if (!skins.has(key)) skins.set(key, []);
          skins.get(key).push(original[t], original[t + 1], original[t + 2]);
        }
      }
      if (code >= 8 && code < 16 || SLAB_BONE[k]) continue;
      const key = k * 8 + c;
      if (!lists.has(key)) lists.set(key, []);
      lists.get(key).push(original[t], original[t + 1], original[t + 2]);
    }
    for (const [key, list] of lists) {
      const k = Math.floor(key / 8), shape = new THREE.BufferGeometry(), n = list.length;
      const p = new Float32Array(n * 3), q = new Float32Array(n * 3), cl = new Float32Array(n * 4), cv = new Float32Array(n), votes = new Map(), centre = vec();
      list.forEach((v, i) => {
        p.set([pos.getX(v), pos.getY(v), pos.getZ(v)], i * 3); q.set([nor.getX(v), nor.getY(v), nor.getZ(v)], i * 3);
        cl.set([col.getX(v), col.getY(v), col.getZ(v), col.getW(v)], i * 4); cv[i] = cav.getX(v);
        votes.set(weights.getX(v), (votes.get(weights.getX(v)) ?? 0) + 1);
        centre.x += p[i * 3]; centre.y += p[i * 3 + 1]; centre.z += p[i * 3 + 2];
      });
      centre.divideScalar(n);
      shape.setAttribute('aRest', new THREE.Float32BufferAttribute(p.slice(), 3));
      for (let i = 0; i < n; i++) { p[i * 3] -= centre.x; p[i * 3 + 1] -= centre.y; p[i * 3 + 2] -= centre.z; }
      shape.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      shape.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3));
      shape.setAttribute('color', new THREE.Float32BufferAttribute(cl, 4));
      shape.setAttribute('_cav', new THREE.Float32BufferAttribute(cv, 1));
      shape.computeBoundingBox();
      const mesh = new THREE.Mesh(shape, pieceSkin);
      mesh.name = `Guardian break ${k} piece ${key % 8}`; mesh.visible = false; mesh.castShadow = true; mesh.frustumCulled = false;
      breakMeshes.push(mesh);
      const bone = body.skeleton.bones[[...votes].sort((a, b) => b[1] - a[1])[0][0]];
      const entry = breaks.get(k) ?? { k, stage: 'whole', at: 0, pieces: [], middle: vec() };
      const hull = [];
      for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 240))) hull.push(vec(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
      entry.pieces.push({ mesh, centre, bone, hull, p: vec(), v: vec(), q: new THREE.Quaternion(), w: vec(), scale: vec(1, 1, 1), bounces: 0, rest: 0, size: shape.boundingBox.getSize(vec()) });
      breaks.set(k, entry);
    }
    // The slabs, measured on the skin they stand for in his stance (group space at load: metres), held in their bone.
    body.updateMatrixWorld(true);
    const inverseGroup = group.matrixWorld.clone().invert();
    for (const [key, list] of [...skins].sort((a, b) => a[0] - b[0])) {
      const k = Math.floor(key / 8), bone = bones[SLAB_BONE[k]], seen = new Set(), points = [], colours = [], normal = vec();
      const a = vec(), b = vec();
      for (let t = 0; t < list.length; t += 3) {
        const [p0, p1, p2] = [0, 1, 2].map(j => body.localToWorld(body.applyBoneTransform(list[t + j], vec().fromBufferAttribute(pos, list[t + j]))).applyMatrix4(inverseGroup));
        normal.add(a.subVectors(p1, p0).cross(b.subVectors(p2, p0)));
        for (const [j, p] of [p0, p1, p2].entries()) {
          if (seen.has(list[t + j])) continue;
          seen.add(list[t + j]); points.push(p);
          colours.push([col.getX(list[t + j]), col.getY(list[t + j]), col.getZ(list[t + j]), col.getW(list[t + j])]);
        }
      }
      if (points.length < 12) continue;
      const colour = colours.reduce((s, x) => s.map((v, i) => v + x[i] / colours.length), [0, 0, 0, 0]);
      const slab = slabFrom(points, normal.normalize(), { thick: SLAB_THICK[k], seed: key, colour, metres: uniforms.uLocalMetres.value });
      const mesh = new THREE.Mesh(slab.geometry, pieceSkin);
      mesh.name = `Guardian break ${k} slab ${key % 8}`; mesh.visible = false; mesh.castShadow = true; mesh.frustumCulled = false;
      breakMeshes.push(mesh);
      // Held in its bone: the slab's place in the bone's space at load, carried by the bone at the break.
      const local = bone.matrixWorld.clone().invert().multiply(group.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(slab.centre.x, slab.centre.y, slab.centre.z));
      const entry = breaks.get(k) ?? { k, stage: 'whole', at: 0, pieces: [], middle: vec() };
      entry.pieces.push({ mesh, centre: slab.centre, bone, local, quiet: k !== BREAK_CAPE, hull: slab.hull, flat: slab.flat, edge: slab.edge, p: vec(), v: vec(), q: new THREE.Quaternion(), w: vec(), scale: vec(1, 1, 1), bounces: 0, rest: 0, size: slab.geometry.boundingBox.getSize(vec()) });
      breaks.set(k, entry);
    }
    for (const [k, m] of middles) if (breaks.has(k)) breaks.get(k).middle.copy(m.sum.divideScalar(m.n));
  }
  const releaseMatrix = new THREE.Matrix4(), boneAt = new THREE.Matrix4(), corner = vec(), spin = new THREE.Quaternion();
  /** The break k starts its warning (or, when `settled`, lies broken at once: a run that starts past it). */
  function startBreak(k, run, settled = false) {
    const entry = breaks.get(k);
    if (!entry || entry.stage !== 'whole') return;
    entry.stage = settled ? 'lying' : 'warn';
    entry.at = run.tick;
    entry.target = k === 2 || k === 3 ? run.story.guardian.arm ?? null : null;
    // The forearm broken off in the floor under his planted fist: it stays standing where it was.
    entry.planted = (k === 2 || k === 3) && !settled && !!run.story.guardian.armPlanted;
    if (settled || BREAK_WARNS[k] === 0) releaseBreak(entry, run, settled);
  }
  const WORLD_UP = vec(0, 1, 0), facing = vec(), across = vec(), tipBack = vec(), tipOut = vec(), groupTurn = new THREE.Quaternion();
  function releaseBreak(entry, run, settled) {
    entry.stage = settled ? 'lying' : 'falling';
    broken |= 1 << entry.k;
    uniforms.uBrokenBits.value = broken;
    body.updateMatrixWorld(true);
    const middle = vec().copy(entry.middle).applyMatrix4(body.matrixWorld);
    group.getWorldQuaternion(groupTurn);
    facing.set(0, 0, 1).applyQuaternion(groupTurn).setY(0).normalize();
    across.crossVectors(WORLD_UP, facing);
    for (const [i, piece] of entry.pieces.entries()) {
      if (piece.local) releaseMatrix.multiplyMatrices(piece.bone.matrixWorld, piece.local);
      else {
        const b = body.skeleton.bones.indexOf(piece.bone);
        boneAt.multiplyMatrices(piece.bone.matrixWorld, body.skeleton.boneInverses[b]);
        releaseMatrix.copy(body.matrixWorld).multiply(body.bindMatrixInverse).multiply(boneAt).multiply(body.bindMatrix).multiply(new THREE.Matrix4().makeTranslation(piece.centre.x, piece.centre.y, piece.centre.z));
      }
      releaseMatrix.decompose(piece.p, piece.q, piece.scale);
      const out = vec(piece.p.x - group.position.x, 0, piece.p.z - group.position.z);
      if (out.lengthSq() < 1e-4) out.set(Math.sin(i * 2.4), 0, Math.cos(i * 2.4));
      out.normalize();
      const fall = Math.sqrt(2 * Math.max(.5, piece.p.y - guardian.y) / 9.8) + .1;
      if (entry.planted) {
        // Held in the cracked floor as it was when the fist broke off: no fall, no turn; it stands there as stone.
        piece.v.set(0, 0, 0); piece.w.set(0, 0, 0); piece.rest = 1; piece.bounces = 2;
      } else if (entry.k === BREAK_CAPE) {
        // The three shoulder slabs slide off the shoulders and back: pushed back (the side ones out too), tipping back.
        const lateral = (piece.p.x - group.position.x) * across.x + (piece.p.z - group.position.z) * across.z;
        const side = Math.abs(lateral) > .6 ? Math.sign(lateral) : 0;
        piece.v.copy(facing).multiplyScalar(-1.1 - .6 * (side === 0)).addScaledVector(across, side * 1.9);
        piece.v.y = .45;
        tipBack.crossVectors(facing, WORLD_UP);
        piece.w.copy(tipBack).multiplyScalar(1.5 + .25 * i).addScaledVector(facing, -side * .7);
      } else if (piece.local) {
        // A shin plate falls forward off the shin, its top first.
        piece.v.copy(facing).multiplyScalar(.9 + .3 * i); piece.v.y = .25;
        tipOut.crossVectors(WORLD_UP, facing);
        piece.w.copy(tipOut).multiplyScalar(2.1 - .4 * i);
      } else if (entry.target) {
        // The forearm and the hand land a body's width apart round where the rules laid the arm.
        const side = (i - (entry.pieces.length - 1) / 2) * 1.6, tx = entry.target.x - out.z * side, tz = entry.target.z + out.x * side;
        piece.v.set((tx - piece.p.x) / (fall + .25), .6, (tz - piece.p.z) / (fall + .25));
        piece.w.set(Math.sin(i * 1.7 + entry.k), Math.cos(i * 2.3), Math.sin(i * 3.1 + 1)).normalize().multiplyScalar(1.4 + .5 * i);
      } else {
        piece.v.set(out.x * (1.8 + .4 * i), .15 + .2 * (i % 2), out.z * (1.8 + .4 * i));
        piece.w.set(Math.sin(i * 1.7 + entry.k), Math.cos(i * 2.3), Math.sin(i * 3.1 + 1)).normalize().multiplyScalar(1.4 + .5 * i);
      }
      if (!entry.planted) { piece.bounces = 0; piece.rest = 0; }
      piece.mesh.visible = true;
      // Lying flat on the stone its shadow is nothing a picture misses: only a falling (or standing) piece casts one.
      piece.mesh.castShadow = !settled;
      if (settled) for (let s = 0; s < 400 && piece.rest < 1; s++) stepPiece(piece, 1 / 60, null);
      placePiece(piece);
      if (!settled && piece.edge && effects?.bits) {
        // The break line goes under a short burst of dust for two or three pictures: the skin is gone, the slab is there.
        for (const [j, e] of piece.edge.entries()) {
          if (piece.quiet && j % 3) continue;
          const f = (j * .618) % 1, w = corner.copy(e).multiply(piece.scale).applyQuaternion(piece.q).add(piece.p);
          const ox = e.x * .5 + piece.v.x * .25, oz = e.z * .5 + piece.v.z * .25;
          // Small, his own grey and falling: no pale ball against the sky.
          effects.bits.add('stoneDust', w.x, w.y, w.z, { vx: ox, vy: -1.2 - .8 * f, vz: oz, size: .45 + .3 * f, grow: .9, life: .26 + .1 * f,
            color: [.25, .26, .3], alpha: .6, drag: 1.6, spin: f - .5, long: 1.4 });
        }
      }
    }
    if (entry.planted) {
      // The fist sits in the cracked floor: never above it, a hand's depth into it (forearm and hand together).
      const sink = (guardian.y ?? 0) - .12 - Math.min(...entry.pieces.map(lowest));
      for (const piece of entry.pieces) { piece.p.y += sink; placePiece(piece); }
    }
    if (!settled) {
      if (entry.planted && effects) {
        // Where the forearm broke from him: grit and a low puff at the elbow, the floor's dust round the fist.
        const top = entry.pieces.reduce((best, piece) => piece.p.y > best.y ? piece.p : best, entry.pieces[0].p);
        effects.dust(top.x, top.y + .6, top.z, 16, 2.4, .7);
        chips(vec(top.x, top.y + .6, top.z), 6);
        const low = entry.pieces.reduce((best, piece) => piece.p.y < best.y ? piece.p : best, entry.pieces[0].p);
        effects.dustRing?.(low.x, (guardian.y ?? 0) + .1, low.z, 12, 1, 2.4);
      } else if (!piece0Slab(entry)) {
        // Grit, low and few: the pieces are the event.
        for (let i = 0; i < 6; i++) effects?.bits.add('crumb', middle.x, middle.y, middle.z, { vx: Math.cos(i * 2.4) * 1.2, vy: .2, vz: Math.sin(i * 2.4) * 1.2,
          size: .12 + (i % 3) * .06, life: 1.1, color: [.30, .30, .34], fall: 22, spin: i });
        effects?.dust(middle.x, middle.y, middle.z, 14, 2.2, .7);
      }
    }
  }
  const piece0Slab = entry => !!entry.pieces[0]?.local;
  /** The lowest point of a piece in the world: over the points it may rest on (a slab), or its box's corners. */
  function lowest(piece) {
    let low = Infinity;
    if (piece.hull) {
      for (const h of piece.hull) low = Math.min(low, corner.copy(h).multiply(piece.scale).applyQuaternion(piece.q).y);
      return piece.p.y + low;
    }
    const b = piece.mesh.geometry.boundingBox;
    for (let c = 0; c < 8; c++) {
      corner.set(c & 1 ? b.max.x : b.min.x, c & 2 ? b.max.y : b.min.y, c & 4 ? b.max.z : b.min.z).multiply(piece.scale).applyQuaternion(piece.q);
      low = Math.min(low, corner.y);
    }
    return piece.p.y + low;
  }
  const flatQ = new THREE.Quaternion(), axisUp = vec();
  function stepPiece(piece, dt, run) {
    if (piece.rest >= 1) return;
    const ground = guardian.y ?? 0;
    if (piece.bounces < 2) {
      piece.v.y -= 9.8 * dt;
      piece.p.addScaledVector(piece.v, dt);
      spin.setFromAxisAngle(axisUp.copy(piece.w).normalize(), piece.w.length() * dt);
      piece.q.premultiply(spin);
      const low = lowest(piece);
      if (low < ground) {
        piece.p.y += ground - low;
        if (piece.bounces === 0 && piece.v.y < -1.5) {
          // One heavy bounce: most of the fall goes into the stone.
          piece.v.set(piece.v.x * .5, -piece.v.y * .22, piece.v.z * .5);
          piece.w.multiplyScalar(.35);
          piece.bounces = 1;
        } else piece.bounces = 2;
        // A shin plate lands at his knee: little dust there, so the leg is seen to give way.
        if (piece.bounces === 1 || !piece.quiet) puff(piece, run, (piece.bounces === 1 ? 1 : .7) * (piece.quiet ? .4 : 1));
      }
      if (piece.bounces === 2) {
        // It settles on its broadest face: a slab on its outside or inside, whichever is nearer; else the box's shortest side up.
        const s = piece.size, local = piece.flat ? piece.flat.clone() : s.x <= s.y && s.x <= s.z ? vec(1, 0, 0) : s.y <= s.z ? vec(0, 1, 0) : vec(0, 0, 1);
        const up = local.clone().applyQuaternion(piece.q);
        if (up.y < 0) local.negate(), up.negate();
        flatQ.setFromUnitVectors(up, vec(0, 1, 0)).multiply(piece.q);
        piece.settleFrom = piece.q.clone(); piece.settleTo = flatQ.clone();
        piece.v.y = 0;
      }
      return;
    }
    // A short slide and the turn onto its face, then still.
    piece.rest = Math.min(1, piece.rest + dt / .3);
    piece.v.x *= Math.exp(-dt * 8); piece.v.z *= Math.exp(-dt * 8);
    piece.p.x += piece.v.x * dt; piece.p.z += piece.v.z * dt;
    piece.q.slerpQuaternions(piece.settleFrom, piece.settleTo, smoothstep(0, 1, piece.rest));
    piece.p.y += ground - lowest(piece);
  }
  function puff(piece, run, size) {
    if (!run) return;
    effects?.dustRing?.(piece.p.x, (guardian.y ?? 0) + .1, piece.p.z, Math.round(10 * size), .9 * size, 2.2 * size);
    effects?.dust(piece.p.x, (guardian.y ?? 0) + .2, piece.p.z, Math.round(10 * size), 2.2, .5);
  }
  function placePiece(piece) {
    piece.mesh.position.copy(piece.p); piece.mesh.quaternion.copy(piece.q); piece.mesh.scale.copy(piece.scale);
    piece.mesh.updateMatrixWorld(true);
  }
  /** Each picture: the warnings run to their place, the falling pieces fall. */
  function updateBreaks(run, dt, story, camera, e, t) {
    if (!whole) return;
    // A broken piece lying by the eye would fill the picture: it is not drawn within a few metres of it.
    if (camera) for (const entry of breaks.values()) if (entry.stage === 'lying' && !entry.planted) {
      for (const piece of entry.pieces) piece.mesh.visible = piece.p.distanceTo(camera.position) > 4.5;
    }
    // Where he comes to lie, the pieces broken off before (and the planted forearm) sink into the stone in the dust of
    // his fall: nothing of them stands by his face or under him in the end's pictures.
    const lying = story.keeperEnd && story.collapse && (e.state === 'finish' && t >= END.dust || e.state === 'dead') ? lyingBody(e, story.collapse.side ?? 'l') : null;
    if (lying) {
      const sink = e.state === 'dead' ? 1 : progress(END.dust, END.dust + 36, t), dx = lying.b.x - lying.a.x, dz = lying.b.z - lying.a.z, l2 = dx * dx + dz * dz;
      for (const entry of breaks.values()) if (entry.stage === 'lying') for (const piece of entry.pieces) {
        const k = THREE.MathUtils.clamp(((piece.p.x - lying.a.x) * dx + (piece.p.z - lying.a.z) * dz) / l2, -.15, 1.2);
        if (Math.hypot(piece.p.x - lying.a.x - dx * k, piece.p.z - lying.a.z - dz * k) > lying.r + 1.6) continue;
        piece.mesh.position.y = piece.p.y - 1.4 * sink;
        piece.mesh.updateMatrixWorld(true);
        if (sink >= 1) piece.mesh.visible = false;
      }
    }
    // A run that starts past a break (a later step, a loaded save) finds it lying.
    if (story.shed) startBreak(BREAK_CAPE, run, true);
    if (story.armLost) startBreak(story.armSide === 'r' ? 3 : 2, run, true);
    if (story.limp) startBreak(story.limpLeg === 'l' ? 4 : 5, run, true);
    let warm = 0;
    for (const entry of breaks.values()) {
      if (entry.stage === 'warn') {
        const age = run.tick - entry.at;
        const span = BREAK_WARNS[entry.k] ?? 24;
        breakWarm.value.set(entry.k, Math.min(1, age / span), 0, 0);
        warm = 1;
        if (age >= span) releaseBreak(entry, run, false);
      } else if (entry.stage === 'falling') {
        if (dt > 0) for (const piece of entry.pieces) { stepPiece(piece, Math.min(dt, 1 / 30), run); placePiece(piece); }
        if (entry.pieces.every(piece => piece.rest >= 1)) { entry.stage = 'lying'; for (const piece of entry.pieces) piece.mesh.castShadow = !!entry.planted; }

      }
    }
    if (!warm) breakWarm.value.y = 0;
  }
  function resetBreaks() {
    broken = uniforms.uBrokenBits.value = 0;
    for (const entry of breaks.values()) { entry.stage = 'whole'; for (const piece of entry.pieces) piece.mesh.visible = false; }
    breakWarm.value.y = 0;
  }

  // Work in metres. An aim is first expressed in the body's frame, then carried into the bone's parent.
  const worldDirection = direction => direction.applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion()));
  const at = vec(), brow = vec();
  function aimWorld(name, direction) {
    const b = bones[name];
    const target = direction.clone().normalize().applyQuaternion(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    const from = vec(0, 1, 0).applyQuaternion(b.quaternion);
    b.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(from, target));
    b.updateWorldMatrix(true, false);
  }
  const aim = (name, x, y, z) => aimWorld(name, worldDirection(vec(x, y, z)));
  function turnInBody(name, axis, angle) {
    const bone = bones[name];
    const local = worldDirection(axis).applyQuaternion(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(local, angle));
    bone.updateWorldMatrix(true, true);
  }
  function bend(upper, lower, end, goal, toward) {
    const start = bones[upper].getWorldPosition(vec()), along = goal.clone().sub(start);
    const scale = model.getWorldScale(vec()).y;
    const a = bones[lower].position.length() * scale, b = bones[end].position.length() * scale;
    const d = THREE.MathUtils.clamp(along.length(), Math.abs(a - b) + .005, a + b - .005);
    along.normalize();
    const knee = (a * a - b * b + d * d) / (2 * d);
    const out = toward.clone().addScaledVector(along, -toward.dot(along)).normalize();
    const mid = start.clone().addScaledVector(along, knee).addScaledVector(out, Math.sqrt(Math.max(0, a * a - knee * knee)));
    const target = start.clone().addScaledVector(along, d);
    aimWorld(upper, mid.sub(start));
    aimWorld(lower, target.sub(bones[lower].getWorldPosition(vec())));
  }
  const arm = (side, a, b) => { aim(side + 'Arm', ...a); aim(side + 'ForeArm', ...b); };
  function hand(side, x, y, z) {
    bend(side + 'Arm', side + 'ForeArm', side + 'Hand', group.localToWorld(vec(x, y, z)),
      worldDirection(vec(side === 'Left' ? 1 : -1, .1, -.3)));
  }
  function hips(drop, lean = 0, twist = 0, roll = 0) {
    bones.Hips.position.y -= drop / model.scale.y;
    bones.Hips.quaternion.premultiply(turn(lean, twist, roll));
    bones.Hips.updateWorldMatrix(true, true);
  }
  const footRest = sides.map(s => group.worldToLocal(bones[s + 'Foot'].getWorldPosition(vec())));
  const footRotation = sides.map(s => bones[s + 'Foot'].getWorldQuaternion(new THREE.Quaternion()));
  const planted = sides.map(() => vec());
  const stepFrom = vec(), stepTo = vec(), footYaws = [0, 0];
  let stepping = 0, strideAt = -Infinity, fromYaw = 0, toYaw = 0, footReady = false, footSerial = -1;
  let streamAt = -1, previous = null, wakeBits = 0, finishBits = 0, catchBits = false, trailAt = -1;
  const entry = save(), ribbonPose = {};
  function footTarget(i, ahead = 0) {
    const p = footRest[i].clone();
    p.z += ahead;
    return group.localToWorld(p);
  }
  function startStep(e, run, foot, turning = false) {
    stepping = foot;
    strideAt = run.tick;
    stepFrom.copy(planted[stepping]);
    const speed = run.story.guardian.shed ? run.tuning.colossus.rageSpeed : run.tuning.colossus.speed;
    stepTo.copy(footTarget(stepping, turning ? .35 : speed * .9 + .85));
    fromYaw = footYaws[stepping];
    toYaw = group.rotation.y;
  }
  const pathFeet = sides.map(() => vec()), pathYaws = [0, 0], stampFrom = vec();
  let stampReady = false;
  let lastPath = null;
  // Longer moves reserve their destinations before they start. Plant each running or
  // lunging foot against that path, with both feet free only in the charge's leap.
  function travelFeet(e, run, t) {
    const caught = e.state === 'caught', scene = run.story.guardian.caught;
    const retreat = caught && t >= 108 && scene?.back;
    const path = retreat ? { from: scene.to, to: scene.back } : caught ? scene : e;
    if (!path?.from || !path.to) return false;
    const span = retreat ? 33 : caught ? 55 : run.tuning.colossus[e.move].travel;
    const age = THREE.MathUtils.clamp((t - (retreat ? 108 : caught ? 0 : e.stateTicks - span)) / span, 0, 1);
    const charge = !caught && e.move === 'charge', steps = charge ? 3 : 2, running = charge ? .67 : 1;
    const f = Math.min(steps, age / running * steps), active = Math.min(steps - 1, Math.floor(f));
    if (path.from !== lastPath) {
      lastPath = path.from;
      for (let i = 0; i < 2; i++) { pathFeet[i].copy(planted[i]); pathYaws[i] = footYaws[i]; }
    }
    const yaw = retreat ? group.rotation.y : Math.atan2(path.to.x - path.from.x, path.to.z - path.from.z);
    const orientation = new THREE.Quaternion().setFromAxisAngle(vec(0, 1, 0), yaw);
    function anchor(i, step) {
      if (step < 0) return pathFeet[i].clone();
      const k = progress(0, 1, Math.min(1, (step + 1.45) / steps * running));
      const p = footRest[i].clone().applyQuaternion(orientation);
      p.x += THREE.MathUtils.lerp(path.from.x, path.to.x, k);
      p.z += THREE.MathUtils.lerp(path.from.z, path.to.z, k);
      p.y += group.position.y;
      return p;
    }
    for (let i = 0; i < 2; i++) {
      let last = active - 1;
      if (last % 2 !== i) last--;
      const before = anchor(i, last);
      planted[i].copy(before);
      footYaws[i] = last < 0 ? pathYaws[i] : yaw;
      if (active % 2 === i) {
        const k = progress(0, 1, f - active);
        planted[i].lerp(anchor(i, active), k);
        planted[i].y += Math.sin(Math.PI * k) * .65;
      }
      if (charge && age > running) {
        const air = footTarget(i, i === 0 ? .4 : -.4);
        air.y += model.position.y;
        planted[i].lerp(air, progress(running, .82, age));
        footYaws[i] = group.rotation.y;
      }
    }
    strideAt = -Infinity;
    return true;
  }
  function feet(e, run, t, attack) {
    const serial = e.foot ?? 0;
    const walking = e.state === 'move' && (Math.hypot(e.x - (e.px ?? e.x), e.z - (e.pz ?? e.z)) > .001 || e.turning);
    if (!footReady) {
      for (let i = 0; i < 2; i++) { planted[i].copy(footTarget(i)); footYaws[i] = group.rotation.y; }
      footSerial = serial; footReady = true;
      if (walking) startStep(e, run, serial % 2, e.turning);
    }
    if (serial !== footSerial || walking && run.tick - strideAt >= 54) {
      // A new stride sets one foot in world space. Only the other moves until the next stride.
      const next = serial !== footSerial ? serial % 2 : 1 - stepping;
      footSerial = serial;
      if (Number.isFinite(strideAt)) { planted[stepping].copy(stepTo); footYaws[stepping] = toYaw; }
      startStep(e, run, next, e.turning);
    }
    const age = THREE.MathUtils.clamp((run.tick - strideAt) / 54, 0, 1);
    if (Number.isFinite(strideAt)) {
      planted[stepping].lerpVectors(stepFrom, stepTo, progress(0, .92, age));
      planted[stepping].y = group.position.y + footRest[stepping].y + Math.sin(Math.PI * age) * .42;
      const angle = Math.atan2(Math.sin(toYaw - fromYaw), Math.cos(toYaw - fromYaw));
      footYaws[stepping] = fromYaw + angle * progress(0, .92, age);
    }
    if (attack && travelFeet(e, run, t)) { applyFeet(); return; }
    if (e.move === 'stamp' && e.state === 'tell') {
      const duration = run.tuning.colossus.stamp.times[0] * (run.story.guardian.shed ? .85 : 1);
      const k = Math.min(1, t / duration);
      // The stamping foot rises from where it stood, not from a rest pose.
      if (!stampReady) { stampFrom.copy(planted[0]); stampReady = true; }
      planted[0].copy(stampFrom).lerp(footTarget(0, 1.0), progress(0, .3, k));
      planted[0].y = stampFrom.y + 2.1 * progress(0, .35, k) * (1 - progress(.78, 1, k));
    }
    else stampReady = false;
    applyFeet();
  }
  function applyFeet() {
    // Give the support knee room to bend while the hip goes forward, keeping the foot at its world target.
    let drop = 0;
    for (let i = 0; i < 2; i++) {
      const s = sides[i], hip = bones[s + 'UpLeg'].getWorldPosition(vec());
      const horizontal = Math.hypot(hip.x - planted[i].x, hip.z - planted[i].z);
      const length = (bones[s + 'Leg'].position.length() + bones[s + 'Foot'].position.length()) * model.scale.y - .025;
      const height = Math.sqrt(Math.max(.15, length * length - horizontal * horizontal));
      drop = Math.max(drop, hip.y - planted[i].y - height);
    }
    bones.Hips.position.y -= drop / model.scale.y;
    bones.Hips.updateWorldMatrix(true, true);
    for (let i = 0; i < 2; i++) {
      const s = sides[i];
      bend(s + 'UpLeg', s + 'Leg', s + 'Foot', planted[i], worldDirection(vec(0, 0, 1)));
      const b = bones[s + 'Foot'];
      const yaw = new THREE.Quaternion().setFromAxisAngle(vec(0, 1, 0), footYaws[i]);
      b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(yaw.multiply(footRotation[i])));
    }
  }

  // The guardian's travel clips. The rules move him by the same table (src/gait.js), so the view plays the clip in
  // place: the rig steps back by the distance the clip carries the pelvis, and each planted foot holds its world point.
  const clips = new Map(source.animations.map(c => [c.name, c]));
  const stance = clips.has('IdleBreath') ? 'IdleBreath' : null;
  const locks = sides.map(() => ({ on: false, at: vec(), q: new THREE.Quaternion(), from: vec(), fromQ: new THREE.Quaternion(), out: 1 }));
  const UP = vec(0, 1, 0), BLEND = .2, RELEASE = .12;
  const blendFrom = save(), finalPose = save(), lastModel = { z: 0, yaw: 0 };
  let blendKey = null, blendAge = BLEND, feetGap = 0;
  const sampleList = (list, t) => {
    const i = Math.min(list.length - 2, Math.max(0, Math.floor(t))), k = Math.min(1, Math.max(0, t - i));
    return list[i] + (list[i + 1] - list[i]) * k;
  };
  function play(name, time) {
    const c = clips.get(name);
    mixer.stopAllAction();
    const action = mixer.clipAction(c).play();
    // (a looping action set to its very end would wrap to its first frame)
    action.time = Math.min(c.duration - 1e-4, Math.max(0, time));
    mixer.update(0);
  }
  /** The stance or the travel clip at this picture's moment. Returns the clip's table and tick, or null. */
  function gaitPose(e, run, mix) {
    const g = e.gait, table = g?.clip ? GAIT[g.clip] : null;
    pose(stand);
    if (!table) {
      if (stance) play(stance, ((run.tick + mix) / 60) % clips.get(stance).duration);
      return null;
    }
    // The clip's moment between the last two ticks; a loop that wrapped counts on from its end.
    let ticks = g.t * mix;
    if (g.pclip === g.clip) {
      const from = g.t < g.pt ? g.pt - table.ticks : g.pt;
      ticks = from + (g.t - from) * mix;
      if (ticks < 0) ticks += table.ticks;
    }
    // Now and then a loop of the walk looks down at the ground ahead: the same steps, so the same table.
    const name = g.clip === 'WalkLoop' && g.loops % 3 === 2 && clips.has('WalkLook') ? 'WalkLook' : g.clip;
    play(clips.has(name) ? name : table.mirror, ticks / 60);
    model.position.z = -sampleList(table.z, ticks);
    if (table.yaw) model.rotation.y = -sampleList(table.yaw, ticks);
    return { table, ticks };
  }
  // The blows and the states between them play their own clips (tools/guardian_anim.py), each wind-up bent onto the
  // rules' tell so that its impact frame lands on the rules' impact. [clip, impact frame, frame he is free (stuck)].
  const BLOW_CLIPS = { fist: ['Fist', 33], sweep: ['Sweep', 31], stamp: ['Stamp', 29], smash: ['Smash', 54, 120],
    backhand: ['Backhand', 36], throw: ['Throw', 24], charge: ['Charge', 86] };
  const frames = name => clips.get(name).duration * 30;

  // ---------------------------------------------------------------- the death (the whole statue)
  // He topples as one body (the clips DeathL / DeathR, baked in Blender: .local/whole/b3 death_bake.py), and in the dust
  // of the impact breaks along his great cracks into thick parts: head, chest, the arms at shoulder and elbow, the hips
  // with one leg, and the other thigh and shin. Each part is the same skinned stone drawn on its own (the body's
  // vertices, its own triangles), carried by a keyed offset of 10-30 cm; the open faces are capped flat in fresh stone
  // (convex caps measured at load on the pose where he lies). No physics: the parts' keys are fixed here.
  const DEATH_CLIPS = whole ? ['DeathL', 'DeathR'].filter(name => clips.has(name)) : [];
  const deathReady = DEATH_CLIPS.length === 2;
  // (he breaks once he has settled flat in the dust: the parts are measured on the pose where he lies)
  const DEATH_BREAK = END.settle;
  // The parts' keys (ticks after DEATH_BREAK, share of the way): a jump, a settle, the last bit.
  const PART_KEYS = [[0, 0], [9, .45], [15, .42], [24, .8], [30, .78], [48, 1]];
  const partKey = age => {
    if (age <= 0) return 0;
    for (let i = 1; i < PART_KEYS.length; i++) if (age <= PART_KEYS[i][0]) {
      const [a, ka] = PART_KEYS[i - 1], [b, kb] = PART_KEYS[i];
      return ka + (kb - ka) * smoothstep(0, 1, (age - a) / (b - a));
    }
    return 1;
  };
  const PART_NAMES = ['head', 'chest', 'armL', 'foreL', 'armR', 'foreR', 'hips', 'thigh', 'shin'];
  // Each part's parent (it parts from it) and how far, in metres.
  // The neck cracks but the collar stays close; the waist and one thigh open most (10-30 cm).
  const PART_FROM = { head: ['chest', .04], armL: ['chest', .04], foreL: ['armL', .05], armR: ['chest', .04], foreR: ['armR', .05], hips: ['chest', .18], thigh: ['hips', .26], shin: ['thigh', .2] };
  // The seams that open and are capped: chest-hips, hips-thigh, thigh-shin (part numbers, the smaller first).
  const CAPPED = new Set([1 * 16 + 6, 6 * 16 + 7, 7 * 16 + 8]);
  // Built once he kneels (the fight is over): some tens of milliseconds of measuring that no picture of the fight waits for.
  let death = [null, null], partMeshes = [];
  /** The death of one side (0 DeathL, 1 DeathR), measured once: only the side he will fall to is built as he kneels. */
  function buildDeath(idx) {
    if (!deathReady || death[idx]) return;
    const saved = save();
    const built = [DEATH_CLIPS[idx]].map(name => {
      // The cracking leg is the one on the falling side.
      const fall = name === 'DeathL' ? 'Left' : 'Right', other = fall === 'Left' ? 'Right' : 'Left';
      const partOf = bone => {
        const n = bone.name.replace(/^mixamorig[:]?/, '');
        if (/^(Head|Neck)/.test(n)) return 0;
        if (/^(Spine1|Spine2|LeftShoulder|RightShoulder|mantle)/.test(n)) return 1;
        if (n === 'LeftArm') return 2;
        if (/^Left(ForeArm|Hand)/.test(n)) return 3;
        if (n === 'RightArm') return 4;
        if (/^Right(ForeArm|Hand)/.test(n)) return 5;
        if (n === fall + 'UpLeg') return 7;
        if (n.startsWith(fall + 'Leg') || n.startsWith(fall + 'Foot') || n.startsWith(fall + 'Toe')) return 8;
        if (/^(Hips|Spine)$/.test(n) || n.startsWith(other)) return 6;
        return 1;
      };
      const boneParts = body.skeleton.bones.map(partOf), skin = geometry.attributes.skinIndex;
      const tris = original.length / 3, triPart = new Uint8Array(tris);
      for (let t = 0; t < tris; t++) {
        const a = boneParts[skin.getX(original[t * 3])], b = boneParts[skin.getX(original[t * 3 + 1])], c = boneParts[skin.getX(original[t * 3 + 2])];
        triPart[t] = b === c ? b : a;
      }
      return { name, triPart };
    });
    {
      // Where he lies: the impact's last pose (the head down), measured once in the body's own group space.
      // (the group placed this picture: its matrix may still be the last picture's)
      group.updateMatrixWorld(true);
      const pos = geometry.attributes.position, at = vec(), inverseGroup = group.matrixWorld.clone().invert();
      for (const d of built) {
        play(d.name, frames(d.name) / 30);
        group.updateMatrixWorld(true);
        const skinned = i => body.localToWorld(body.applyBoneTransform(i, at.fromBufferAttribute(pos, i))).applyMatrix4(inverseGroup).clone();
        // The parts' middles and the seams between them (edges whose two triangles lie in two parts).
        const sums = PART_NAMES.map(() => ({ sum: vec(), n: 0 })), edges = new Map(), seams = new Map();
        for (let t = 0; t < d.triPart.length; t++) {
          const part = d.triPart[t];
          for (let j = 0; j < 3; j++) {
            const u = original[t * 3 + j], v = original[t * 3 + (j + 1) % 3];
            if (j === 0 && t % 4 === 0) { sums[part].sum.add(skinned(u)); sums[part].n++; }
            const key = Math.min(u, v) * 1048576 + Math.max(u, v), other = edges.get(key);
            if (other === undefined) { edges.set(key, part); continue; }
            if (other === part) continue;
            const pair = Math.min(part, other) * 16 + Math.max(part, other);
            if (!seams.has(pair)) seams.set(pair, new Set());
            seams.get(pair).add(u).add(v);
          }
        }
        const middle = sums.map(m => m.n ? m.sum.divideScalar(m.n) : null);
        // The keyed offset of each part: out from its parent along the ground, the parent's own offset carried.
        const offset = PART_NAMES.map(() => vec());
        for (const [i, name] of PART_NAMES.entries()) {
          const from = PART_FROM[name];
          if (!from || !middle[i]) continue;
          const parent = PART_NAMES.indexOf(from[0]), out = middle[i].clone().sub(middle[parent] ?? middle[1]).setY(0);
          if (out.lengthSq() < 1e-6) out.set(1, 0, 0);
          // Each part moves on its own, 10-30 cm: no part travels with its parent's slide as well.
          offset[i].copy(out.normalize()).multiplyScalar(from[1]).setY(-.02);
        }
        // A flat cap of fresh stone over each seam, on both sides: the convex outline of the seam's points in its plane.
        const caps = [];
        for (const [pair, set] of seams) {
          const a = Math.floor(pair / 16), b = pair % 16;
          // Caps only where he opens wide (the waist, the hip and knee of the cracking leg): the neck, shoulders and
          // elbows only crack, their seams stay close (a cap there would stand out past the collar and the pauldrons).
          if (set.size < 10 || !CAPPED.has(pair)) continue;
          const points = [...set].map(skinned);
          const centre = points.reduce((s, p) => s.add(p), vec()).divideScalar(points.length);
          // The plane: its normal the seam's thinnest direction (power iteration on the covariance's inverse spread).
          const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
          for (const p of points) { const q = [p.x - centre.x, p.y - centre.y, p.z - centre.z]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cov[r][c] += q[r] * q[c]; }
          for (let r = 0; r < 3; r++) cov[r][r] += 1e-4;
          let n = middle[b] && middle[a] ? middle[b].clone().sub(middle[a]).normalize() : vec(0, 1, 0);
          // Inverse iteration toward the smallest spread, started from the line between the two parts' middles.
          const m = new THREE.Matrix3().set(...cov.flat()).invert();
          for (let k = 0; k < 12; k++) n.applyMatrix3(m).normalize();
          if (middle[b] && middle[a] && n.dot(middle[b].clone().sub(middle[a])) < 0) n.negate();
          let u = vec(0, 1, 0).cross(n);
          if (u.lengthSq() < .01) u = vec(1, 0, 0).cross(n);
          u.normalize();
          const w = n.clone().cross(u);
          // Only the seam's points near its plane, and not the far strays of a ragged seam (a cape's hem, a pauldron's rim):
          // the cap is the clean section of the stone, never a sheet out past the body.
          const near = points.filter(p => Math.abs(p.clone().sub(centre).dot(n)) < .3);
          const flat = near.map(p => [p.clone().sub(centre).dot(u), p.clone().sub(centre).dot(w)]);
          const radii = flat.map(([x, y]) => Math.hypot(x, y)).sort((x, y) => x - y), cut = Math.min(radii[Math.floor(radii.length * .5)] * 1.35, radii[Math.floor(radii.length * .8)] ?? 0);
          const kept = flat.filter(([x, y]) => Math.hypot(x, y) <= cut).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
          if (kept.length < 8) continue;
          // Andrew's monotone chain.
          const cross = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
          const hull = [];
          for (const pass of [kept, [...kept].reverse()]) {
            const start = hull.length;
            for (const p of pass) { while (hull.length >= start + 2 && cross(hull.at(-2), hull.at(-1), p) <= 0) hull.pop(); hull.push(p); }
            hull.pop();
          }
          if (hull.length < 3) continue;
          for (const [part, sign] of [[a, 1], [b, -1]]) {
            const corners = [];
            const at2 = ([x, y]) => centre.clone().addScaledVector(u, x * .92).addScaledVector(w, y * .92).addScaledVector(n, -.015 * sign);
            for (let i = 0; i < hull.length; i++) {
              const p = at2(hull[i]), q = at2(hull[(i + 1) % hull.length]), c = centre.clone().addScaledVector(n, -.015 * sign);
              if (sign > 0) corners.push(c, p, q); else corners.push(c, q, p);
            }
            const shape = new THREE.BufferGeometry().setFromPoints(corners);
            shape.computeVertexNormals();
            const metres = uniforms.uLocalMetres.value;
            shape.setAttribute('aRest', new THREE.Float32BufferAttribute(corners.flatMap(p => [p.x / metres, p.y / metres, p.z / metres]), 3));
            // Fresh stone of his own grey, no break light of the fight in it.
          shape.setAttribute('color', new THREE.Float32BufferAttribute(corners.flatMap(() => [.8, .12, 0, 4 / 32]), 4));
            shape.setAttribute('_cav', new THREE.Float32BufferAttribute(corners.map(() => .5), 1));
            const mesh = new THREE.Mesh(shape, pieceSkin);
            mesh.name = `Guardian end cap ${PART_NAMES[part]}`; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.castShadow = true;
            caps.push({ mesh, part });
          }
        }
        // The resting head for the eye: the head's place and the way its face looks, in group space.
        const head = bones.Head, face = vec(-1, 0, 0).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion()).invert());
        const crown = vec(0, 1, 0).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion()).invert());
        Object.assign(d, { offset, caps, middle, head: head.getWorldPosition(vec()).applyMatrix4(inverseGroup).add(offset[0]), face, crown });
      }
      mixer.stopAllAction();
      pose(stand);
      group.updateMatrixWorld(true);
    }
    // The triangles of the body as he is drawn now (no break comes after the kneel), part by part in one index the
    // parts share: one small upload when they appear.
    for (const d of built) {
      const index = new original.constructor(original.length), ranges = [];
      let n = 0;
      for (let part = 0; part < PART_NAMES.length; part++) {
        const start = n;
        for (let t = 0; t < d.triPart.length; t++) if (d.triPart[t] === part && drawnTriangle(t * 3)) {
          index[n++] = original[t * 3]; index[n++] = original[t * 3 + 1]; index[n++] = original[t * 3 + 2];
        }
        ranges.push([start, n - start]);
      }
      Object.assign(d, { index: new THREE.BufferAttribute(index.slice(0, n), 1), ranges });
    }
    death[idx] = built[0];
    // The parts drawn after the break: the body's skinned stone, each with its own triangles, carried by its offset.
    if (!partMeshes.length) partMeshes = PART_NAMES.map(name => {
      const shape = new THREE.BufferGeometry();
      for (const [key, attribute] of Object.entries(geometry.attributes)) shape.setAttribute(key, attribute);
      shape.setDrawRange(0, 0);
      const mesh = new THREE.SkinnedMesh(shape, body.material);
      mesh.name = `Guardian end part ${name}`;
      // Detached: the bones give the skinned stone in the world, the mesh's own matrix carries the part's offset.
      mesh.bind(body.skeleton, body.bindMatrix);
      mesh.bindMode = THREE.DetachedBindMode;
      mesh.bindMatrixInverse.identity();
      mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false;
      mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false; mesh.visible = false;
      if (body.customDepthMaterial) mesh.customDepthMaterial = body.customDepthMaterial;
      return mesh;
    });
    pose(saved);
    group.updateMatrixWorld(true);
  }

  /** A direction of the lying body (group space) on the ground in the world: { dx, dz } or { sx, sz }. */
  const flatDir = (v, key) => {
    const w = v.clone().applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion())).setY(0);
    if (w.lengthSq() < 1e-6) w.set(1, 0, 0);
    w.normalize();
    return { [key + 'x']: w.x, [key + 'z']: w.z };
  };
  const deathSide = story => (story.collapse?.side ?? story.deathSide ?? 'l') === 'r' ? 1 : 0;
  const deathOf = story => death[deathSide(story)];
  let deathShown = null, partedHead = null;
  const partTurn = new THREE.Matrix4(), partMove = new THREE.Matrix4(), groupInverse = new THREE.Matrix4();
  /** The parts: shown from the break on (their triangles taken as the body is drawn now), offset by their keys. */
  function showDeath(d, age) {
    // (they hang in the group only while they are shown: hidden, they would still count in his bounds)
    if (!d || age < 0) {
      if (deathShown) { for (const mesh of partMeshes) group.remove(mesh); for (const x of death) for (const c of x?.caps ?? []) group.remove(c.mesh); deathShown = null; }
      return false;
    }
    if (deathShown !== d) {
      for (const x of death) for (const c of x?.caps ?? []) { c.mesh.visible = x === d; if (x === d) group.add(c.mesh); else group.remove(c.mesh); }
      partMeshes.forEach((mesh, i) => {
        group.add(mesh);
        mesh.geometry.setIndex(d.index);
        mesh.geometry.setDrawRange(...d.ranges[i]);
        mesh.visible = d.ranges[i][1] > 0;
      });
      deathShown = d;
    }
    const k = partKey(age);
    groupInverse.copy(group.matrixWorld).invert();
    partMeshes.forEach((mesh, i) => {
      const o = d.offset[i], c = d.middle[i] ?? vec();
      // A small turn about the upright through its middle (two or three degrees), with the slide.
      const turn = ((i * .618) % 1 - .5) * .09 * k;
      partMove.makeTranslation(o.x * k, o.y * k, o.z * k).multiply(partTurn.makeTranslation(c.x, c.y, c.z)).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
      mesh.matrixWorld.copy(group.matrixWorld).multiply(partMove).multiply(groupInverse);
      for (const cap of d.caps) if (cap.part === i) { cap.mesh.matrix.copy(partMove); cap.mesh.matrixWorldNeedsUpdate = true; }
    });
    return true;
  }
  // Rule ticks onto clip frames by pieces: [tick, frame] pairs.
  const warp = (t, pairs) => {
    for (let i = 1; i < pairs.length; i++) if (t <= pairs[i][0] || i === pairs.length - 1) {
      const [a, fa] = pairs[i - 1], [b, fb] = pairs[i];
      return fa + (fb - fa) * THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
    }
    return 0;
  };
  let flinch = null, lastAction = null;
  const flinchRest = new Map(), UPPER = /Spine|Neck|Head|Shoulder|Arm|Hand/;
  /** A hit makes the chest and head snap away from the side it came from, on top of whatever he is doing. */
  function addFlinch(dt) {
    if (!flinch || !clips.has(flinch.name)) return;
    const frame = flinch.age * 30;
    if (frame >= frames(flinch.name)) { flinch = null; return; }
    const now = save();
    if (!flinchRest.has(flinch.name)) { pose(stand); play(flinch.name, 0); flinchRest.set(flinch.name, save()); }
    pose(stand); play(flinch.name, frame / 30);
    const snap = save(), rest = flinchRest.get(flinch.name), q = new THREE.Quaternion();
    pose(now);
    joints.forEach((b, i) => {
      if (UPPER.test(b.name)) b.quaternion.multiply(q.copy(rest[i][1]).invert().multiply(snap[i][1]));
    });
    flinch.age += dt;
  }
  // One cast plays one timeline: the frame never runs back across tell, strike, stuck and tired.
  let cast = { key: null, state: null, from: 0, reached: 0 };
  /** The clip and frame the guardian's state plays now, or null where the older posed footwork still serves. */
  function actionClip(e, run, t) {
    const { state, move } = e, story = run.story.guardian, spec = run.tuning.colossus;
    const has = name => clips.has(name) && name;
    const clip = (name, frame) => ({ name, frame, table: GAIT[name] ?? null });
    if (state === 'stagger' && has('Stagger')) return clip('Stagger', t / 2);
    // The fist meets the braced spear at tick 79, is shoved off at 110 and he has recovered by 145.
    if (state === 'caught' && has('Caught')) return clip('Caught', warp(t, [[0, 0], [79, 27], [110, 55], [145, 72]]));
    const leg = story.limpLeg === 'l' ? 'L' : 'R';
    if (state === 'downed' && has('KneeCrash' + leg)) {
      const crash = frames('KneeCrash' + leg);
      // The plates fall off the shin first (the break's short warning), then the knee goes.
      const g = Math.max(0, t - KNEE_GIVE);
      return g / 2 < crash || !has('DownedBreath' + leg) ? clip('KneeCrash' + leg, Math.min(crash, g / 2))
        : clip('DownedBreath' + leg, (g / 2 - crash) % frames('DownedBreath' + leg));
    }
    if (state === 'rising' && has('Rise' + leg)) return clip('Rise' + leg, Math.min(frames('Rise' + leg), t / 2));
    const blow = BLOW_CLIPS[move];
    if (!blow || !['tell', 'strike', 'stuck', 'tired'].includes(state)) return null;
    // The cast is what the rules committed to: its phase then, not now (a shed or a lost arm mid-cast changes nothing).
    const phase = e.castPhase ?? story, rage = phase.shed ? .85 : 1;
    let [name, impact, freed] = blow;
    if (phase.armLost && has(name + 'One')) name += 'One';
    if (move === 'throw' && phase.shed && !phase.armLost && has('ThrowTwice')) name = 'ThrowTwice';
    if (!has(name)) return null;
    const end = frames(name), key = `${e.cast ?? ''}:${move}`;
    // The rules forget the cast's number when the blow lands (finishAttack): its stuck and tired go on with the same cast.
    if (key !== cast.key && !(key === `:${move}` && cast.key?.endsWith(`:${move}`))) cast = { key, state: null, from: 0, reached: 0 };
    if (state !== cast.state) Object.assign(cast, { state, from: cast.reached });
    let frame;
    if (state === 'tell') {
      const windup = move === 'throw' ? Math.round(spec.throw.tell * rage) : move === 'stamp' ? Math.round(spec.stamp.times[0] * rage) : e.stateTicks;
      if (t <= windup) frame = impact * t / Math.max(1, windup);
      // The second block leaves the other hand an interval after the first.
      else if (name === 'ThrowTwice') frame = warp(t - windup, [[0, impact], [spec.throw.interval, 39], [spec.throw.interval + 60, end]]);
      else frame = impact + (t - windup) / 2;
    } else if (state === 'strike') frame = Math.max(impact, cast.from) + t / 2;
    // Stuck and tired play on from wherever the cast had got to, to the clip's free frame or its end.
    else if (state === 'stuck') frame = cast.from + ((freed ?? end) - cast.from) * Math.min(1, t / Math.max(1, e.stateTicks));
    else frame = cast.from + (end - cast.from) * Math.min(1, t / Math.max(1, e.stateTicks));
    frame = THREE.MathUtils.clamp(Math.max(frame, cast.reached), 0, end);
    cast.reached = frame;
    lastAction = { name, frame };
    return { ...clip(name, frame), impact };
  }
  /** Play the action's clip in place. A blow that carries him moves the body in the rules along the same travel, so
   * the clip's own root motion is taken out here: the pelvis stays on the rules' body, wherever it was sent. */
  function actionPose(e, act) {
    pose(stand);
    play(act.name, act.frame / 30);
    const table = act.table;
    if (table?.impact) model.position.z = -sampleList(table.z, act.frame * 2);
    if (whole && /^Smash/.test(act.name)) unfold();
  }
  // The smash folds him in two: pelvis and three spine bones together tip him past level, and the chest with the cape on
  // it closes over the belly into one dark mass. The whole statue keeps part of the spine's bend back (the pelvis still
  // dives) and the fists are carried back to where the clip put them.
  const SPINE = ['Spine', 'Spine1', 'Spine2', 'Head'], UNFOLD = .45;
  function unfold() {
    group.updateMatrixWorld(true);
    const fists = sides.map(s => group.worldToLocal(bones[s + 'Hand'].getWorldPosition(vec())));
    for (const name of SPINE) bones[name].quaternion.slerp(stand[joints.indexOf(bones[name])][1], UNFOLD);
    bones.Spine.updateWorldMatrix(true, true);
    sides.forEach((s, i) => hand(s, fists[i].x, fists[i].y, fists[i].z));
  }
  /** Carry a saved pose into the rig's new place so that the body stays where it was in the world. */
  function rebase(saved, from, to) {
    const hips = joints.indexOf(bones.Hips), s = model.scale.y;
    const [p, q] = saved[hips];
    p.multiplyScalar(s).applyAxisAngle(UP, from.yaw);
    p.z += from.z - to.z;
    p.applyAxisAngle(UP, -to.yaw).multiplyScalar(1 / s);
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, from.yaw - to.yaw));
  }
  /** Ease from the last picture into a new clip or state over a fifth of a second. */
  // Out of a pose far from his stance (the smash's dive, however short its stuck time) he straightens over half a second.
  const SLOW_OUT = /^act:(Smash|Stagger|KneeCrash|DownedBreath)/, SLOW_BLEND = .5;
  let blendLength = BLEND;
  function blendInto(key, real) {
    const now = { z: model.position.z, yaw: model.rotation.y };
    if (key !== blendKey) {
      if (blendKey !== null) {
        joints.forEach((_, i) => { blendFrom[i][0].copy(finalPose[i][0]); blendFrom[i][1].copy(finalPose[i][1]); });
        rebase(blendFrom, lastModel, now);
        blendAge = 0;
        blendLength = SLOW_OUT.test(blendKey) && !key.startsWith('act:') ? SLOW_BLEND : BLEND;
      }
      blendKey = key;
    }
    Object.assign(lastModel, now);
    if (blendAge >= blendLength) return;
    blendAge = Math.min(blendLength, blendAge + real);
    const k = smoothstep(0, blendLength, blendAge), target = save();
    pose(blendFrom, target, k);
  }
  /** Planted feet keep their world point and turn; a lifted foot follows its clip again over a few frames. */
  function lockFeet(table, ticks, real) {
    group.updateMatrixWorld(true);
    const want = [], turns = [];
    for (let i = 0; i < 2; i++) {
      const b = bones[sides[i] + 'Foot'], lock = locks[i];
      const clipAt = b.getWorldPosition(vec()), clipQ = b.getWorldQuaternion(new THREE.Quaternion());
      const down = !table || table.contacts[i].some(([a, z]) => ticks >= a && ticks <= z);
      if (down && !lock.on) {
        lock.on = true;
        lock.at.copy(clipAt);
        lock.q.copy(clipQ);
      } else if (!down && lock.on) {
        lock.on = false;
        lock.from.copy(lock.at); lock.fromQ.copy(lock.q);
        lock.out = 0;
      }
      if (lock.on) {
        // How far the foot's own clip has gone from its hold: the correction the legs make (tests read it).
        feetGap = Math.max(feetGap, Math.hypot(clipAt.x - lock.at.x, clipAt.z - lock.at.z));
        want.push(lock.at.clone()); turns.push(lock.q.clone());
        continue;
      }
      lock.out = Math.min(1, lock.out + real / RELEASE);
      const k = smoothstep(0, 1, lock.out);
      want.push(lock.from.clone().lerp(clipAt, k));
      turns.push(lock.fromQ.clone().slerp(clipQ, k));
    }
    // Lower the pelvis only as much as a stretched leg needs, then bend each leg to its foot.
    let drop = 0;
    for (let i = 0; i < 2; i++) {
      const s = sides[i], hip = bones[s + 'UpLeg'].getWorldPosition(vec());
      const length = (bones[s + 'Leg'].position.length() + bones[s + 'Foot'].position.length()) * model.scale.y - .02;
      const reach = hip.distanceTo(want[i]);
      if (reach > length) drop = Math.max(drop, reach - length);
    }
    if (drop) {
      bones.Hips.position.y -= drop / model.scale.y;
      bones.Hips.updateWorldMatrix(true, true);
    }
    for (let i = 0; i < 2; i++) {
      const s = sides[i], knee = bones[s + 'Leg'].getWorldPosition(vec()).sub(bones[s + 'UpLeg'].getWorldPosition(vec()));
      bend(s + 'UpLeg', s + 'Leg', s + 'Foot', want[i], knee.normalize());
      const b = bones[s + 'Foot'];
      b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turns[i]));
      b.updateWorldMatrix(false, true);
    }
  }
  // The seated statue's head and bowl in the world (the stage passes them; else from its placing, tools/vigil.py units).
  const placedStatue = new THREE.Matrix4().compose(vec(guardian.x, guardian.y ?? 0, guardian.z),
    new THREE.Quaternion().setFromAxisAngle(vec(0, 1, 0), guardian.yaw ?? 0), vec(1, 1, 1).multiplyScalar(guardian.size ?? 1));
  const statueHead = guardian.statueHead?.clone() ?? vec(0, 7.5, .6).applyMatrix4(placedStatue);
  const statueBowl = guardian.bowl ? vec().setFromMatrixPosition(guardian.bowl) : vec(0, 4.91, 2.53).applyMatrix4(placedStatue);
  // The middle of his head stands about this far over the Head bone (metres, measured on the whole body).
  const HEAD_MIDDLE = .5;
  /** The body in the seated statue's place: standing (the statue's head is as high as his), moved so his head is the
   *  statue's, feet on the stone, both hands at its bowl. */
  function statuePose() {
    pose(stand);
    group.updateMatrixWorld(true);
    const off = statueHead.clone().sub(bones.Head.getWorldPosition(vec()).add(vec(0, HEAD_MIDDLE, 0)));
    const parent = bones.Hips.parent, q = parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    bones.Hips.position.add(off.applyQuaternion(q).divideScalar(parent.getWorldScale(vec()).x));
    bones.Hips.updateWorldMatrix(true, true);
    for (let i = 0; i < 2; i++) { planted[i].copy(footTarget(i)); footYaws[i] = group.rotation.y; }
    applyFeet();
    const bowl = group.worldToLocal(statueBowl.clone());
    hand('Left', bowl.x + .62, bowl.y - .12, bowl.z - .05);
    hand('Right', bowl.x - .62, bowl.y - .12, bowl.z - .05);
  }
  function freeFeet() { for (const lock of locks) { lock.on = false; lock.out = 1; } }

  const world = new THREE.Group();
  // The torn paving shares the moon, lamps and baked stone grain of the guardian.
  const rockGeometry = new THREE.BoxGeometry(1.6, 1.6, 1.6, 2, 2, 2);
  const points = rockGeometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const p = vec().fromBufferAttribute(points, i);
    p.clampScalar(-.74, .74);
    const cut = Math.max(.74, (Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.z)) / 1.65);
    p.multiplyScalar(.74 / cut);
    p.x += .11 * Math.sin(7 * p.y + 4 * p.z);
    p.y += .09 * Math.sin(5 * p.x - 3 * p.z);
    p.z += .10 * Math.cos(8 * p.x + 5 * p.y);
    points.setXYZ(i, p.x, p.y, p.z);
  }
  rockGeometry.computeVertexNormals();
  function stoneColors(g) {
    g.setAttribute('color', new THREE.Float32BufferAttribute(
      Array.from({ length: g.attributes.position.count }, () => [1, .22, 0, 1]).flat(), 4));
  }
  stoneColors(rockGeometry);
  const rockShading = { head: mapHead, albedo: guardianLight.maps, uniforms: mapUniforms };
  const rockMaterial = guardian.skin?.(rockShading.uniforms, rockShading) ??
    stone({ tint: 0xe4e4f2, moss: 0, key: 'guardian-block', ...rockShading });
  const faceLight = { value: new THREE.Vector4(0, 0, 0, 0) }, faceWarm = guardian.face?.warm ?? { value: new THREE.Vector4(0, 0, 0, 0) };
  // The sculpted face of the end (the stage's statue head, guardian.face), laid where the stone face came to rest.
  const calmFace = guardian.face ? new THREE.Mesh(guardian.face.geometry, guardian.face.material) : null;
  if (calmFace) { calmFace.name = 'Guardian calm face'; calmFace.visible = false; calmFace.castShadow = true; calmFace.receiveShadow = true; }
  const FACE_SCALE = .6, FACE_SINK = .15;
  // Under the laid face a contact shadow: dark where its cheek and hair touch the stone, a soft shade round it, so it
  // lies with its weight on the floor. An ellipse fitted to the face's lowest points, on the paving.
  const faceShade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`varying vec2 vP;
      void main() {
        float r = length(vP), core = 1. - smoothstep(.12, .5, r), soft = 1. - smoothstep(.25, 1., r);
        gl_FragColor = vec4(vec3(.02, .015, .04), min(.9, .7 * core + .42 * soft * soft));
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  faceShade.name = 'Guardian calm face shade'; faceShade.visible = false; faceShade.renderOrder = 1;
  let faceLaid = null;
  function layFace(run, rest) {
    const scene = run.story.guardian.collapse, lie = headRest(run);
    if (faceLaid === scene || !lie) return;
    faceLaid = scene;
    const { front, top, geometry } = guardian.face;
    const F = vec(lie.dx, Math.tan(lie.tilt), lie.dz).normalize(), T = vec(lie.sx, 0, lie.sz).normalize();
    const world = new THREE.Matrix4().makeBasis(T.clone().cross(F), T, F), own = new THREE.Matrix4().makeBasis(top.clone().cross(front), top, front);
    calmFace.quaternion.setFromRotationMatrix(world.multiply(own.transpose()));
    calmFace.scale.setScalar(FACE_SCALE);
    let low = Infinity;
    const p = vec(), at = geometry.attributes.position, index = geometry.index;
    for (let i = 0; i < index.count; i++) low = Math.min(low, p.fromBufferAttribute(at, index.getX(i)).multiplyScalar(FACE_SCALE).applyQuaternion(calmFace.quaternion).y);
    // It settles into the grit, so it lies with its weight on its cheek instead of resting on the tips of its hair.
    calmFace.position.set(lie.x, guardian.y - low - FACE_SINK, lie.z);
    calmFace.updateMatrixWorld(true);
    // The shade: the spread of the points within a few centimetres of the floor, and wider round them.
    let n = 0, mx = 0, mz = 0, xx = 0, zz = 0, xz = 0;
    const seen = new Set();
    for (let k = 0; k < index.count; k++) {
      const i = index.getX(k);
      if (seen.has(i)) continue;
      seen.add(i);
      p.fromBufferAttribute(at, i).applyMatrix4(calmFace.matrixWorld);
      if (p.y > guardian.y + .2) continue;
      n++; mx += p.x; mz += p.z; xx += p.x * p.x; zz += p.z * p.z; xz += p.x * p.z;
    }
    if (n > 2) {
      mx /= n; mz /= n; xx = xx / n - mx * mx; zz = zz / n - mz * mz; xz = xz / n - mx * mz;
      const mid = (xx + zz) / 2, spread = Math.sqrt(Math.max(0, ((xx - zz) / 2) ** 2 + xz * xz));
      const angle = .5 * Math.atan2(2 * xz, xx - zz);
      faceShade.position.set(mx, guardian.y + .012, mz);
      faceShade.rotation.set(0, -angle, 0);
      faceShade.scale.set(Math.sqrt(mid + spread) * 2.6 + .3, 1, Math.sqrt(Math.max(0, mid - spread)) * 2.6 + .3);
      faceShade.updateMatrixWorld(true);
    }
  }
  // The chunks are the body's stone: no pale worn touch on their cut edges, the cut itself dark and rough.
  const chunkShading = { head: '#define NO_WORN\nuniform vec4 uGuardian, uFaceLight, uFaceWarm;\nvarying vec4 vGold;\n' + GOLD_VEINS + mapHead,
    vertexHead: 'attribute vec4 aGold;\n', vertex: 'vGold = aGold;',
    albedo: /* glsl */`
      // A broken head's stone face keeps his eyes while it stays on him.
      float eyes = vGold.w > .5 ? eyeFar(vGold.xyz) : 9.;
      vec3 veins = goldVeins(vGold.xyz, length(fwidth(vAt)) * .7) * step(.5, vGold.w) * smoothstep(.14, .3, eyes);
      diffuseColor.rgb *= (1. - .55 * min(1., dot(veins, vec3(.3)))) * (1. - .6 * min(1., uEyeGlow) * (1. - smoothstep(.1, .24, eyes)));
      glow += veins + eyeLight(eyes);
      float cut = 1. - smoothstep(.4, .6, vStone.r);
      vec3 rough = vec3(vnoise(vAt.xy * 7.), vnoise(vAt.yz * 7. + 3.), vnoise(vAt.zx * 7. + 7.)) - .5;
      n = normalize(n + rough * .6 * cut);
      diffuseColor.rgb *= mix(1., .4, cut) * (1. - .28 * cut * smoothstep(.3, .8, vnoise(vAt.xz * 11. + vAt.y * 5.)));
      glow += vec3(.25, .06, .7) * vStone.b * min(1., uGuardian.x) * smoothstep(uGuardian.z - .3, uGuardian.z + .3, vAt.y);
` +
      /* glsl */`
      // The calm face: a soft cool fill from the eye's side so its features read, and in the last shot the warm light
      // of the Keeper's sword from one side, on the face and the stone round it.
      float nearFace = 1. - smoothstep(.55, 1.2, distance(vAt, uFaceLight.xyz));
      glow += diffuseColor.rgb * vec3(.26, .27, .38) * uFaceLight.w * nearFace * (.3 + .7 * max(dot(n, v), 0.));
      vec3 toWarm = uFaceWarm.xyz - vAt; float warmFar = length(toWarm), warmFall = max(0., 1. - warmFar / 3.4);
      glow += diffuseColor.rgb * vec3(1.75, .82, .3) * uFaceWarm.w * warmFall * warmFall * clamp((dot(n, toWarm / max(warmFar, .001)) + .15) / 1.15, 0., 1.);
` + guardianLight.maps,
    uniforms: { ...mapUniforms, uGuardian: uniforms.uGuardian, uFire: noPowerFire, uFaceLight: faceLight, uFaceWarm: faceWarm,
      uGold: uniforms.uGold, uGoldReach: uniforms.uGoldReach, uWound: uniforms.uWound, uLocalMetres: uniforms.uLocalMetres,
      uEyeL: uniforms.uEyeL, uEyeR: uniforms.uEyeR, uEyeGlow: uniforms.uEyeGlow } };
  const chunkMaterial = guardian.skin?.(chunkShading.uniforms, chunkShading) ??
    stone({ tint: 0xe4e4f2, moss: 0, key: 'guardian-chunk', ...chunkShading });
  // The whole body's carving is its own (no plate maps: they were laid on the plates' UVs).
  const mappedMaterials = whole ? [rockMaterial, chunkMaterial] : [skin, rockMaterial, chunkMaterial];
  const rocks = new THREE.InstancedMesh(rockGeometry, rockMaterial, 2);
  rocks.name = 'Guardian blocks'; rocks.count = 0; rocks.frustumCulled = false;
  function fallenMesh(name, accepts) {
    const attributes = { position: [], normal: [], color: [], uv: [] };
    const point = vec(), normalPoint = vec(), center = vec();
    const indices = [];
    const remapped = new Map(), pieceBounds = new Map();
    for (let i = 0; i < original.length; i++) {
      const id = original[i];
      if (!accepts(piece.getX(id))) continue;
      if (!remapped.has(id)) {
        remapped.set(id, remapped.size);
        point.fromBufferAttribute(geometry.attributes.position, id);
        normalPoint.fromBufferAttribute(geometry.attributes.normal, id).add(point);
        body.applyBoneTransform(id, point);
        body.applyBoneTransform(id, normalPoint);
        body.localToWorld(point); body.localToWorld(normalPoint);
        group.worldToLocal(point); group.worldToLocal(normalPoint);
        const rigid = piece.getX(id);
        if (!pieceBounds.has(rigid)) pieceBounds.set(rigid, new THREE.Box3());
        pieceBounds.get(rigid).expandByPoint(point);
        normalPoint.sub(point).normalize();
        attributes.position.push(...point.toArray()); attributes.normal.push(...normalPoint.toArray());
        const col = geometry.attributes.color, uv = geometry.attributes.uv;
        attributes.color.push(col.getX(id), col.getY(id), col.getZ(id), col.getW(id));
        attributes.uv.push(uv?.getX(id) ?? 0, uv?.getY(id) ?? 0);
        center.add(point);
      }
      indices.push(remapped.get(id));
    }
    center.divideScalar(remapped.size);
    const shape = new THREE.BufferGeometry();
    for (const [key, values] of Object.entries(attributes)) shape.setAttribute(key, new THREE.Float32BufferAttribute(values, key === 'uv' ? 2 : key === 'color' ? 4 : 3));
    shape.setIndex(indices);
    shape.translate(-center.x, -center.y, -center.z);
    for (const box of pieceBounds.values()) box.translate(center.clone().negate());
    const material = stone({ tint: 0xbbbad0, moss: 0, key: 'guardian-fallen', head: 'uniform float uHiddenPieces[27]; uniform vec4 uKeeperSight;\n',
      uniforms: { uHiddenPiece: uniforms.uHiddenPiece, uHiddenPieces: uniforms.uHiddenPieces, uKeeperSight: uniforms.uKeeperSight, uFire: noPowerFire }, albedo: pieceDither + '\ndiffuseColor.rgb *= .76;' });
    const mesh = new THREE.Mesh(shape, material);
    mesh.userData.pieceBounds = pieceBounds;
    mesh.userData.center = center;
    mesh.userData.originalIndex = shape.index.array.slice();
    mesh.name = name; mesh.visible = false; mesh.castShadow = true;
    return mesh;
  }
  const fallenMantle = fallenMesh('Guardian shed mantle', id => id === MANTLE);
  const fallenArm = fallenMesh('Guardian fallen arm', id => LEFT_ARM.has(id));
  const fallenRightArm = fallenMesh('Guardian fallen right arm', id => RIGHT_ARM.has(id));
  const detached = new Map();
  const chunkPoses = new Map(), phaseRecords = new Map();
  const settled = new THREE.Mesh(new THREE.BufferGeometry(), fallenMantle.material);
  settled.name = 'Guardian settled ruin'; settled.castShadow = true;
  let settledKey = '';
  // A fractured block in the plate's bone space. Normalize its irregular
  // shape so each instance follows the plate's measured three-axis bounds.
  // A column of cracked rock shaped like the limb: a rounded square section, a little waisted, broken facets.
  // RAW_ROWS rows along its length; the stones it breaks into at the end are runs of whole rows.
  const RAW_ROWS = 6;
  function rawRock(p) {
    const a = Math.atan2(p.z, p.x), r = Math.hypot(p.x, p.z);
    const square = r / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)), .001) ** .35;
    const waist = 1 - .12 * Math.cos(p.y * Math.PI * 2) * (r > .01 ? 1 : 0);
    const jag = 1 + .07 * Math.sin(11 * p.y + 3 * a) + .05 * Math.sin(17 * a - 5 * p.y);
    const k = r > 1e-4 ? Math.min(.62, square * waist * jag) / r : 0;
    return p.set(p.x * k, p.y + .03 * Math.sin(9 * a), p.z * k);
  }
  const rawShape = new THREE.CylinderGeometry(.5, .5, 1, 9, RAW_ROWS).toNonIndexed();
  {
    const at = rawShape.attributes.position, p = vec();
    for (let i = 0; i < at.count; i++) at.setXYZ(i, ...rawRock(p.fromBufferAttribute(at, i)).toArray());
    rawShape.computeVertexNormals();
    stoneColors(rawShape);
  }
  rawShape.computeBoundingBox();
  const rawBox = rawShape.boundingBox, rawSize = rawBox.getSize(vec()), rawCenter = rawBox.getCenter(vec());
  rawShape.translate(-rawCenter.x, -rawCenter.y, -rawCenter.z);
  rawShape.scale(1 / rawSize.x, 1 / rawSize.y, 1 / rawSize.z);
  rawShape.computeBoundingBox();
  // Stone `part` of `of` along the raw column: the same rows and the same surface, so the stones stacked make the column
  // to the vertex. Each is closed; where it broke from its neighbour its face is a low ragged cone (alpha 0 in the
  // colour: the end's gold burns there). In the unit column's space, as rawShape.
  function rawPart(part, of) {
    const from = Math.round(RAW_ROWS * part / of), to = Math.round(RAW_ROWS * (part + 1) / of);
    const y0 = -.5 + from / RAW_ROWS, y1 = -.5 + to / RAW_ROWS;
    const shape = new THREE.CylinderGeometry(.5, .5, y1 - y0, 9, to - from).translate(0, (y0 + y1) / 2, 0).toNonIndexed();
    const at = shape.attributes.position, p = vec(), colors = [];
    const tip = [Math.sin(part * 2.3 + of) * .13, Math.cos(part * 1.7 + of * 2) * .13];
    for (let t = 0; t < at.count; t += 3) {
      const ys = [0, 1, 2].map(k => at.getY(t + k));
      const cap = Math.abs(ys[0] - ys[1]) < 1e-6 && Math.abs(ys[1] - ys[2]) < 1e-6;
      const side = cap ? Math.sign(ys[0] - (y0 + y1) / 2) : 0, broken = side > 0 && part < of - 1 || side < 0 && part > 0;
      for (let k = 0; k < 3; k++) {
        rawRock(p.fromBufferAttribute(at, t + k));
        // The cone's tip: off the middle, and into the neighbour (it never shows while they are one).
        if (broken && Math.hypot(at.getX(t + k), at.getZ(t + k)) < 1e-6) p.set(tip[0], p.y + side * (.07 + .04 * (part % 2)), tip[1]);
        at.setXYZ(t + k, p.x, p.y, p.z);
        colors.push(1, .22, 0, broken ? 0 : 1);
      }
    }
    shape.computeVertexNormals();
    shape.translate(-rawCenter.x, -rawCenter.y, -rawCenter.z);
    shape.scale(1 / rawSize.x, 1 / rawSize.y, 1 / rawSize.z);
    shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    return shape;
  }
  const coreMatrix = new THREE.Matrix4(), coreLocal = new THREE.Matrix4();
  const corePulse = { value: .7 };
  // The raw stone under broken plates takes the end's gold too, measured in the world from the wound (uBrow).
  const RAW_CRACKS = /* glsl */`
      float seam = sin(dot(vRaw, vec3(7., 4., 5.)) + vnoise(vRaw.xy * 4.) * 2.);
      float branch = sin(dot(vRaw, vec3(-5., 6., 3.)) + vnoise(vRaw.zy * 5.) * 2.);
      float crack = max((1. - smoothstep(.04, .15, abs(seam))) * smoothstep(-.6, -.15, branch),
        (1. - smoothstep(.04, .15, abs(branch))) * (1. - smoothstep(.2, .7, abs(seam))));
      diffuseColor.rgb *= vec3(.27, .25, .35) * (1. - .65 * crack);
      float hit = uStrikeAt.w * (1. - smoothstep(.15, 1.5, distance(vAt, uStrikeAt.xyz)));
      glow += vec3(.38, .09, 1.1) * crack * (uCorePulse + 1.6 * hit) * (1. - uGold);`;
  // aWound (per column): the shin he broke last while he is down on that knee. Its cracks open wide and burn hot, far over
  // every other crack on him, and the whole column glows a little from within: the wound is found at a glance.
  const coreShading = { head: 'varying vec3 vRaw; varying float vWound; uniform float uCorePulse; uniform vec4 uStrikeAt, uBrow;\n' + GOLD_VEINS,
    vertexHead: 'attribute float aWound;\n', vertex: 'vRaw = position * 2.; vWound = aWound;',
    albedo: RAW_CRACKS + /* glsl */`
      if (vWound > 0.) {
        float open = max((1. - smoothstep(.05, .38, abs(seam))) * smoothstep(-.8, -.1, branch),
          (1. - smoothstep(.05, .38, abs(branch))) * (1. - smoothstep(.2, .9, abs(seam))));
        float core = (1. - smoothstep(.0, .12, abs(seam))) * smoothstep(-.5, -.1, branch);
        diffuseColor.rgb *= 1. - .5 * vWound * open;
        glow += vWound * ((vec3(2.4, .9, 5.2) * open + vec3(2.2, 1.6, 3.) * core) * (1.1 + .9 * uCorePulse)
          + vec3(.4, .1, 1.1) * (.7 + .3 * uCorePulse));
      }
      if (uGold > 0.) glow += goldNet(vAt, distance(vAt, uBrow.xyz), length(fwidth(vAt)) * .7);`,
    uniforms: { uCorePulse: corePulse, uStrikeAt: uniforms.uStrikeAt, uFire: noPowerFire, uBrow: uniforms.uBrow,
      uGold: uniforms.uGold, uGoldReach: uniforms.uGoldReach, uWound: uniforms.uWound, uLocalMetres: uniforms.uLocalMetres } };
  const rawStone = guardian.skin?.(coreShading.uniforms, coreShading) ?? stone({ tint: 0xe4e4f2, moss: 0, key: 'guardian-core', ...coreShading });
  const wound = new THREE.InstancedBufferAttribute(new Float32Array(25), 1);
  rawShape.setAttribute('aWound', wound);
  const cores = new THREE.InstancedMesh(rawShape, rawStone, 25);
  cores.name = 'Guardian exposed stone'; cores.count = 0; cores.frustumCulled = false;
  // In the end the raw stone breaks too: each column under a broken plate is one to three closed stones (by its length)
  // that stay on its bone, the same surface to the vertex, until its piece falls; then they fall with the chunks' flight,
  // the end's gold in the body's own space on them and burning in the faces they broke on.
  const coreStoneShading = { head: 'varying vec3 vRaw; varying vec4 vGold; uniform float uCorePulse; uniform vec4 uStrikeAt;\n' + GOLD_VEINS,
    vertexHead: 'attribute vec3 aRaw; attribute vec4 aGold;\n', vertex: 'vRaw = aRaw * 2.; vGold = aGold;',
    albedo: RAW_CRACKS + /* glsl */`
      float broken = 1. - vStone.a, px = length(fwidth(vAt)) * .7;
      vec3 veins = goldVeins(vGold.xyz, px);
      diffuseColor.rgb *= (1. - .5 * min(1., dot(veins, vec3(.3)))) * (1. - .45 * broken);
      glow += veins * (1. - broken);
      // The face it broke on: dark rough stone split by a close web of hot fissures, a little warmth deep between them;
      // it goes out with the rest of the gold as he falls.
      if (broken > .5 && uGold > 0.) {
        vec3 q = vGold.xyz * uLocalMetres;
        vec2 wide = goldEdge(q * 2.6 + 3.1), close = goldEdge(q * 6.5 + 9.7);
        float fissure = goldLine(abs(wide.x) / 2.6, .016, px) + .7 * goldLine(abs(close.x) / 6.5, .006, px) * step(.35, close.y);
        float deep = exp(-abs(wide.x) * 9.) * (.5 + .5 * wide.y);
        glow += uGold * (vec3(2.4, 1.3, .36) * fissure + vec3(.55, .2, .04) * deep);
      }`,
    uniforms: { uCorePulse: corePulse, uStrikeAt: uniforms.uStrikeAt, uFire: noPowerFire,
      uGold: uniforms.uGold, uGoldReach: uniforms.uGoldReach, uWound: uniforms.uWound, uLocalMetres: uniforms.uLocalMetres,
      uEyeL: uniforms.uEyeL, uEyeR: uniforms.uEyeR, uEyeGlow: uniforms.uEyeGlow } };
  const coreStoneMaterial = guardian.skin?.(coreStoneShading.uniforms, coreStoneShading) ??
    stone({ tint: 0xe4e4f2, moss: 0, key: 'guardian-core-stones', ...coreStoneShading });
  let coreStones = null;
  // Built at the first end, when the bones stand at their true size (coreSize() measures the hand in metres).
  function makeCoreStones() {
    const entries = [], toBone = new THREE.Matrix4(), chest = bounds.get(1);
    const middle = chest ? chest.bone.localToWorld(chest.box.getCenter(vec())) : group.getWorldPosition(vec());
    for (const [id, { bone, box }] of bounds) {
      const scale = bone.getWorldScale(vec()), size = coreSize(box.getSize(vec()), scale);
      const length = size.y * scale.y, of = length > 3 ? 3 : length > 1.6 ? 2 : 1;
      const local = new THREE.Matrix4().makeScale(size.x, size.y, size.z).setPosition(box.getCenter(vec()));
      const normalLocal = new THREE.Matrix3().getNormalMatrix(local);
      toBone.copy(bone.matrixWorld).invert();
      for (let part = 0; part < of; part++) {
        const shape = rawPart(part, of), at = shape.attributes.position, normal = shape.attributes.normal;
        const points = [], normals = [], center = vec(), p = vec();
        for (let i = 0; i < at.count; i++) {
          p.fromBufferAttribute(at, i).applyMatrix4(local);
          points.push(p.x, p.y, p.z); center.add(p);
          normals.push(...p.fromBufferAttribute(normal, i).applyNormalMatrix(normalLocal).toArray());
        }
        center.divideScalar(at.count);
        shape.setAttribute('aRaw', at.clone());
        shape.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(at.count * 2), 2));
        shape.setIndex(Array.from({ length: at.count }, (_, i) => i));
        const outward = bone.localToWorld(center.clone()).sub(middle).transformDirection(toBone);
        entries.push({ piece_index: id, piece: PIECE_NAMES[id], group: 'core', chunk: part, node: { name: `core_${PIECE_NAMES[id]}_${part}` },
          geometry: shape, points, normals, center, centre: center.toArray(), outward: outward.toArray(),
          volume: size.x * size.y * size.z / of * .7, position: vec(), matrix: new THREE.Matrix4(), moving: false });
      }
    }
    const set = makeChunkSet(entries, coreStoneMaterial, guardian.y, { name: 'Guardian core stones', local: entry => toBody(entry.piece_index),
      crumble: (p, r) => chips(vec(p.x, guardian.y + .2, p.z), 6 + Math.round(r * 6)) });
    world.add(set.mesh);
    return set;
  }
  const held = new THREE.InstancedMesh(rockGeometry, rawStone, HELD.length * 4);
  held.name = 'Guardian held stones'; held.count = 0; held.frustumCulled = false;
  const chains = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.1, .4, 2.6), transparent: true, opacity: .6, depthWrite: false, blending: THREE.AdditiveBlending }), HELD.length);
  chains.name = 'Guardian chains of light'; chains.count = 0; chains.frustumCulled = false;
  const chainMatrix = new THREE.Matrix4(), chainTurn = new THREE.Quaternion(), up = vec(0, 1, 0);
  const heart = new THREE.Mesh(rockGeometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, .45, 3.4) }));
  heart.name = 'Guardian exposed core';
  const shards = new THREE.InstancedMesh(rockGeometry, new THREE.MeshStandardMaterial({ color: 0x655c76, roughness: .95 }), 27 * 3);
  shards.name = 'Guardian scattered stone'; shards.count = 0; shards.frustumCulled = false;

  function detach(id, record, ending, run) {
    let fall = detached.get(id);
    if (!fall) {
      const mesh = fallenMesh(`Guardian broken piece ${id}`, p => p === id);
      mesh.userData.pieceName = PIECE_NAMES[id];
      const from = group.localToWorld(mesh.userData.center.clone());
      if (Number.isFinite(record.x) && run.tick - record.tick > 3) from.set(record.x, record.y, record.z);
      const { bone, box } = bounds.get(id), size = box.getSize(vec()).multiply(bone.getWorldScale(vec()));
      const radius = Math.max(.18, Math.max(size.x, size.y, size.z) * .25);
      const footprint = Math.max(.18, size.length() * .5);
      const angle = id * 2.39996 + run.seed * .17;
      const dx = ending ? Math.sin(angle) : record.fx ?? Math.sin(angle), dz = ending ? Math.cos(angle) : record.fz ?? Math.cos(angle);
      const origin = Number.isFinite(record.x) ? record : from;
      const to = rubbleRestSpot({ x: origin.x + dx * (3 + id % 3 * .7), z: origin.z + dz * (3 + id % 3 * .7) },
        footprint, run.hero, run.story.guardian.landing);
      fall = { mesh, from, to, radius, footprint, angle, yaw: record.yaw ?? group.rotation.y, at: record.tick };
      detached.set(id, fall);
      world.add(mesh);
    }
    return fall;
  }

  function chunkPose(id, record, run) {
    const key = `${id}:${record.tick}`;
    if (!chunkPoses.has(key)) {
      const { bone, box } = bounds.get(id), matrix = bone.matrixWorld.clone();
      if (run.tick - record.tick > 3 && Number.isFinite(record.x) && !record.arm) {
        const center = box.getCenter(vec()).applyMatrix4(matrix);
        matrix.setPosition(vec().setFromMatrixPosition(matrix).add(vec(record.x, record.y, record.z).sub(center)));
      }
      chunkPoses.set(key, matrix);
    }
    return chunkPoses.get(key);
  }

  function phaseRecord(id, story, tick) {
    if (!phaseRecords.has(id)) {
      const { bone, box } = bounds.get(id), p = bone.localToWorld(box.getCenter(vec()));
      const arm = id === MANTLE ? null : story.arm;
      phaseRecords.set(id, { x: p.x, y: p.y, z: p.z, tick: id === MANTLE ? (Number.isFinite(shedAt) ? shedAt : tick) : story.armAt ?? tick,
        yaw: group.rotation.y, arm });
    }
    return phaseRecords.get(id);
  }

  function ruins(run, e, mix) {
    const story = run.story.guardian, broken = new Map(), ending = new Set(), endRecords = new Map();
    const still = [];
    if (!whole) for (const [name, part] of Object.entries(story.parts ?? {})) if (part.stage === 'broken' && part.break) {
      for (const id of PARTS[name].pieces) if (bounds.has(id)) broken.set(id, part.break);
    }
    if (story.collapse?.coreRemoved && !broken.has(1) && !whole) broken.set(1, story.collapse.coreRemoved);
    // The pieces broken before the end: raw stone shows under them (not the plates that only leave in the end).
    const fought = new Set(broken.keys()), corePieces = new Set();
    for (const record of story.collapse?.detached ?? []) {
      if (!broken.has(record.id)) broken.set(record.id, record);
      ending.add(record.id);
      endRecords.set(record.id, record);
    }
    const realRecords = new Map(broken);
    if (story.shed && !whole && (!realRecords.has(MANTLE) || realRecords.get(MANTLE).final)) realRecords.set(MANTLE, phaseRecord(MANTLE, story, run.tick));
    if (story.armLost && !whole) for (const id of armPieces(story)) {
      if (!realRecords.has(id) || realRecords.get(id).final) realRecords.set(id, phaseRecord(id, story, run.tick));
    }
    // Preserve the exact pose even when the chunk file is still being fetched.
    for (const [id, record] of realRecords) chunkPose(id, record, run);
    if (endRecords.has(0)) chunkPose(0, endRecords.get(0), run);
    cores.count = shards.count = 0;
    const downed = downedLight(e, e.stateTick + mix), limpShin = PARTS[story.limpLeg === 'l' ? 'shin_l' : 'shin_r'].pieces[0];
    // In the end the raw stone is drawn as stones of its own that fall with their pieces (coreStones).
    const ended = !!story.collapse && (e.state === 'finish' || e.state === 'dead');
    let movedRest = false;
    for (const [id, record] of broken) {
      // The existing phase rubble owns the mantle and lost arm when already detached by that phase.
      if (!whole && (story.shed && id === MANTLE && !story.parts?.mantle_back?.break || story.armLost && armPieces(story).has(id) && (record.final || record.x === undefined))) {
        if (detached.has(id)) detached.get(id).mesh.visible = false;
        continue;
      }
      if (fought.has(id) && !(story.armLost && armPieces(story).has(id))) corePieces.add(id);
      if (corePieces.has(id) && !ended && e.state !== 'dead') {
        const { bone, box } = bounds.get(id), center = box.getCenter(vec());
        const size = coreSize(box.getSize(vec()), bone.getWorldScale(vec()));
        coreLocal.makeScale(size.x, size.y, size.z).setPosition(center);
        coreMatrix.multiplyMatrices(bone.matrixWorld, coreLocal);
        wound.array[cores.count] = id === limpShin ? downed : 0;
        cores.setMatrixAt(cores.count++, coreMatrix);
      }
      if (chunks) continue;
      const fall = detach(id, record, record.final || ending.has(id) && record.x === undefined, run);
      const to = rubbleRestSpot(fall.to, fall.footprint, run.hero, story.landing);
      movedRest ||= to.x !== fall.to.x || to.z !== fall.to.z;
      fall.to = to;
      const age = Math.max(0, (run.tick + mix - fall.at) / 60);
      const landing = (2.4 + Math.sqrt(2.4 ** 2 + 36 * Math.max(0, fall.from.y - fall.radius))) / 18;
      const k = Math.min(1, age / (landing + .3));
      const p = fall.mesh.position;
      p.set(THREE.MathUtils.lerp(fall.from.x, fall.to.x, k), Math.max(fall.radius, fall.from.y + 2.4 * age - 9 * age * age), THREE.MathUtils.lerp(fall.from.z, fall.to.z, k));
      if (age >= landing) p.y = fall.radius + .24 * Math.max(0, 1 - (age - landing) * 2) * Math.abs(Math.sin((age - landing) * 17));
      fall.mesh.rotation.set(id === 0 ? -Math.PI * .5 * k : k * (1.5 + id % 3), fall.yaw + fall.angle * k, id === 0 ? 0 : k * .8, 'YXZ');
      fall.mesh.visible = age < landing + .5;
      if (!fall.mesh.visible) still.push(id);
      for (let j = 0; j < 3; j++) {
        const a = fall.angle + j * 2.4, spread = k * (.4 + j * .27), s = .14 + .06 * ((id + j) % 3);
        const spot = { x: p.x + Math.sin(a) * spread, z: p.z + Math.cos(a) * spread };
        const to = k === 1 ? rubbleRestSpot(spot, s * 1.6, run.hero, story.landing) : spot;
        instance(shards, shards.count++, to.x, Math.max(s, p.y * (1 - k) + s), to.z, s * 1.6, s, s * 1.2, k * a, a * k, k * j);
      }
    }
    for (const [id, fall] of detached) if (chunks || !broken.has(id)) fall.mesh.visible = false;
    const key = still.join(',');
    if (settledKey !== key || movedRest) {
      settledKey = key;
      settled.geometry.dispose();
      const shapes = still.map(id => {
        const mesh = detached.get(id).mesh;
        mesh.updateMatrix();
        return mesh.geometry.clone().applyMatrix4(mesh.matrix);
      });
      settled.geometry = shapes.length ? mergeGeometries(shapes) : new THREE.BufferGeometry();
      for (const shape of shapes) shape.dispose();
    }
    settled.visible = still.length > 0;
    cores.visible = cores.count > 0; shards.visible = shards.count > 0;
    corePulse.value = .2 + .7 * heartbeat(run.tick + mix);
    // He holds by will: floating stones in a chain of light where nothing is left between two broken parts.
    held.count = chains.count = 0;
    if (e.state !== 'dead' && !whole) for (const [a, b] of heldJoints(story)) {
      const [from, to] = [a, b].map(name => {
        const { bone, box } = bounds.get(PARTS[name].pieces[0]);
        return bone.localToWorld(box.getCenter(vec()));
      });
      // In the end the will lets go when either side falls: the light goes out and the stones drop to the paving.
      const gone = Math.min(...[a, b].flatMap(name => PARTS[name].pieces).map(id => endRecords.get(id)?.tick ?? Infinity));
      const age = Math.max(0, (run.tick + mix - gone) / 60), hold = 1 - Math.min(1, age / .2);
      const length = from.distanceTo(to), mid = from.clone().lerp(to, .5), axis = to.clone().sub(from).normalize();
      if (hold > 0) {
        chainTurn.setFromUnitVectors(up, axis);
        chainMatrix.compose(mid, chainTurn, vec(.045 * hold, length, .045 * hold));
        chains.setMatrixAt(chains.count++, chainMatrix);
      }
      for (let i = 1; i <= 4; i++) {
        const f = i / 5, bob = .09 * Math.sin((run.tick + mix) * .05 + i * 1.7) * hold, size = .1 + .05 * ((i + a.length) % 3);
        const p = from.clone().lerp(to, f);
        instance(held, held.count++, p.x + bob * axis.z, Math.max(guardian.y + size * .8, p.y + bob - 4.9 * age * age), p.z - bob * axis.x,
          size, size * .8, size, (run.tick + mix) * .02 * i * hold, i * 1.3, (run.tick + mix) * .015 * hold);
      }
    }
    held.visible = held.count > 0; chains.visible = chains.count > 0;
    chains.material.opacity = .35 + .4 * heartbeat(run.tick + mix);
    held.instanceMatrix.needsUpdate = chains.instanceMatrix.needsUpdate = true;
    faceLight.value.w = faceWarm.value.w = 0;
    if (chunks) {
      fallenMantle.visible = fallenArm.visible = fallenRightArm.visible = false;
      // In the finish the Keeper is drawn on his landing, not where the rules hold him.
      const keeper = e.state === 'finish' && story.landing ? story.landing : run.hero;
      chunks.update(realRecords, endRecords, bounds, (id, record) => chunkPose(id, record, run), run.tick + mix, run.seed, keeper, story.landing, eyeAt,
        // The calm face's patch is kept clear while the end is shown; after it the ruin is ordinary rubble.
        e.state === 'finish' && story.collapse ? headRest(run) : null, !!calmFace);
    }
    if (ended) {
      coreStones ??= makeCoreStones();
      const keeper = e.state === 'finish' && story.landing ? story.landing : run.hero, attached = new Set(), falling = new Map();
      for (const id of corePieces) {
        if (endRecords.has(id)) falling.set(id, endRecords.get(id));
        else if (e.state === 'finish') attached.add(id);
      }
      coreStones.update(falling, new Map(), bounds, (id, record) => chunkPose(id, record, run), run.tick + mix, run.seed, keeper, story.landing, eyeAt,
        e.state === 'finish' ? headRest(run) : null, false, attached);
    } else if (coreStones) coreStones.mesh.visible = false;
    if (calmFace) calmFace.visible = faceShade.visible = false;
    if (endRecords.has(0)) {
      const face = chunks?.entries.find(entry => entry.piece === 'head' && entry.group === 'end' && entry.flight);
      let head = face?.position ?? detached.get(0)?.mesh.position;
      // At rest the stone head gives way to the sculpture's own: the calm young face, on its cheek where it fell.
      if (calmFace && face && (run.tick + mix - endRecords.get(0).tick) / 60 >= face.flight.duration) {
        layFace(run, face.flight.rest);
        calmFace.visible = faceShade.visible = true;
        head = calmFace.position;
      }
      if (head) {
        setFallenHead(run, head);
        faceLight.value.set(head.x, head.y, head.z, 1);
        // The warm light of the Keeper's blade, held low at his side between him and the face and a little toward the
        // eye, so it falls across the face from its crown: only in the shots of the face.
        const t = e.state === 'finish' ? e.stateTick + mix : 0, keeper = story.landing, lie = headRest(run);
        if (t >= END.head - 2 && keeper && lie) {
          const dx = keeper.x - head.x, dz = keeper.z - head.z, l = Math.hypot(dx, dz) || 1;
          faceWarm.value.set(head.x + dx / l * .8 + lie.dx * .9, guardian.y + .95, head.z + dz / l * .8 + lie.dz * .9, 1.5 * smoothstep(END.head - 2, END.head + 6, t));
        } else faceWarm.value.w = 0;
      }
    }
    // The open heart goes with the chest: it dims to nothing as its stone leaves.
    const heartGone = endRecords.has(1) ? 1 - Math.min(1, (run.tick + mix - endRecords.get(1).tick) / 9) : 1;
    heart.visible = story.coreOpen && !whole && heartGone > 0 && e.state !== 'dead';
    if (heart.visible) {
      const { bone, box } = bounds.get(1), pulse = (1 + .16 * Math.sin((run.tick + mix) * .2)) * heartGone;
      heart.position.copy(bone.localToWorld(box.getCenter(vec()))).add(worldDirection(vec(0, 0, .32)));
      heart.scale.set(.27 * pulse, .43 * pulse, .27 * pulse);
      const gold = e.state === 'finish' ? smoothstep(60, 78, e.stateTick + mix) : 0;
      heart.material.color.setRGB(1.7 + gold * 2.3, .45 + gold * 2, 3.4 - gold * 2.7);
    }
    cores.instanceMatrix.needsUpdate = shards.instanceMatrix.needsUpdate = wound.needsUpdate = true;
  }
  const holeGeometry = new THREE.BufferGeometry(), rim = [], holeColors = [];
  const edge = (i, r, y) => vec(Math.cos(i * Math.PI / 6) * r, y, Math.sin(i * Math.PI / 6) * r);
  for (let i = 0; i < 12; i++) {
    const a = edge(i, .66 + .06 * (i % 3), 0), b = edge(i + 1, .66 + .06 * ((i + 1) % 3), 0);
    const c = edge(i, 1 + .08 * (i % 3), .035), d = edge(i + 1, 1 + .08 * ((i + 1) % 3), .035);
    for (const [spot, color] of [[vec(), .05], [a, .13], [b, .13], [a, .13], [c, .33], [b, .13], [b, .13], [c, .33], [d, .30]]) {
      rim.push(...spot.toArray()); holeColors.push(color * .87, color * .86, color);
    }
  }
  // Jagged fractures radiate out of the broken paving and remain under the rubble.
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = 1.35 + .18 * (i % 4);
    const start = vec(Math.cos(a) * .6, .045, Math.sin(a) * .6);
    const corner = vec(Math.cos(a + .16) * 1.02, .045, Math.sin(a + .16) * 1.02);
    const end = vec(Math.cos(a - .08) * r, .045, Math.sin(a - .08) * r);
    const offset = vec(-Math.sin(a) * .05, 0, Math.cos(a) * .05);
    const points = [start, start.clone().add(offset), corner, corner, corner.clone().add(offset), end];
    for (const p of points) { rim.push(...p.toArray()); holeColors.push(.08, .075, .10); }
  }
  holeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(rim, 3));
  holeGeometry.setAttribute('color', new THREE.Float32BufferAttribute(holeColors, 3));
  const holes = new THREE.InstancedMesh(holeGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 16);
  holes.name = 'Guardian pavement holes'; holes.count = 0; holes.frustumCulled = false;
  const tooth = new THREE.IcosahedronGeometry(1, 0);
  stoneColors(tooth);
  const chipsWave = new THREE.InstancedMesh(tooth, rockMaterial, 36);
  chipsWave.name = 'Guardian stamp wave'; chipsWave.count = 0; chipsWave.frustumCulled = false;
  const crackGeometry = new THREE.BufferGeometry();
  const crackVertices = new Float32Array(36 * 18);
  crackGeometry.setAttribute('position', new THREE.BufferAttribute(crackVertices, 3));
  const crackWave = new THREE.Mesh(crackGeometry, new THREE.MeshBasicMaterial({ color: 0x211f35, side: THREE.DoubleSide }));
  crackWave.name = 'Guardian stamp cracks'; crackWave.frustumCulled = false; crackWave.visible = false;
  const transform = new THREE.Object3D(), violet = new THREE.Color(1.4, .45, 2.5), rockColor = new THREE.Color(1, 1, 1);
  // Colours from the start: a colour buffer made at the first throw would be a new program then.
  for (let i = 0; i < 2; i++) rocks.setColorAt(i, rockColor);
  const crater = new THREE.InstancedMesh(holeGeometry, holes.material, 8);
  const debris = new THREE.InstancedMesh(rockGeometry, rockMaterial, 8 * 7);
  crater.name = 'Guardian impact craters'; debris.name = 'Guardian impact rubble';
  crater.count = debris.count = 0; crater.frustumCulled = debris.frustumCulled = false;
  // The Keeper's knee splits the paving in long, forked radial fractures, lit from within by the clash.
  const braceCrackShape = new THREE.BufferGeometry(), braceAt = [], braceColors = [];
  function crackSegment(a, b, width, y, color) {
    const side = b.clone().sub(a).normalize().cross(vec(0, 1, 0)).multiplyScalar(width);
    const corners = [a.clone().sub(side), a.clone().add(side), b.clone().sub(side), b.clone().add(side)];
    for (const i of [0, 1, 2, 1, 3, 2]) {
      braceAt.push(corners[i].x, y, corners[i].z); braceColors.push(...color);
    }
  }
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4 + .1 * Math.sin(i * 2.3), length = 1.45 + .3 * (i % 3);
    const point = (r, a) => vec(Math.sin(a) * r, 0, Math.cos(a) * r);
    const start = point(.08, angle), bend = point(length * .43, angle + .16), end = point(length, angle - .05);
    for (const [a, b, width] of [[start, bend, .065], [bend, end, .035], [bend, point(length * .84, angle + .48), .025]]) {
      crackSegment(a, b, width, .035, [.075, .035, .095]);
      crackSegment(a, b, width * .37, .041, i % 3 === 0 ? [2.1, 1.05, .28] : [1.25, .48, 2.7]);
    }
  }
  braceCrackShape.setAttribute('position', new THREE.Float32BufferAttribute(braceAt, 3));
  braceCrackShape.setAttribute('color', new THREE.Float32BufferAttribute(braceColors, 3));
  const braceCrack = new THREE.Mesh(braceCrackShape, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide,
    transparent: true, depthWrite: false }));
  braceCrack.name = 'Keeper knee cracks';
  const impactRuns = new WeakMap();
  function impactsOf(run) {
    const story = run.story.guardian;
    if (!impactRuns.has(story)) impactRuns.set(story, []);
    return impactRuns.get(story);
  }
  function leaveImpact(run, p, id, caught = false) {
    const impacts = impactsOf(run);
    if (impacts.some(impact => impact.id === id && impact.caught === caught)) return;
    impacts.push({ x: p.x, y: p.y ?? guardian.y, z: p.z, id, caught, at: run.tick });
    if (impacts.length > 8) impacts.shift();
  }
  const sheds = new WeakMap();
  let shedAt = -Infinity, shedFrom = vec(), shedEnd = vec();
  function instance(mesh, index, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    transform.position.set(x, y, z); transform.scale.set(sx, sy, sz); transform.rotation.set(rx, ry, rz);
    transform.updateMatrix(); mesh.setMatrixAt(index, transform.matrix);
  }
  function scenery(run, dt, mix, e) {
    const story = run.story.guardian;
    rocks.count = 0;
    for (const p of run.projectiles) if (p.kind === 'block' && rocks.count < 2) {
      const k = run.tick - p.born + mix, x = THREE.MathUtils.lerp(p.px ?? p.x, p.x, mix),
        y = THREE.MathUtils.lerp(p.py ?? p.y, p.y, mix), z = THREE.MathUtils.lerp(p.pz ?? p.z, p.z, mix);
      instance(rocks, rocks.count, x, y, z, .88, .74, .92, k * .08, k * .11, p.id);
      rocks.setColorAt(rocks.count++, p.returning ? violet : rockColor);
      if (dt > 0 && run.tick !== trailAt && run.tick % 4 === 0) {
        effects?.bits.add('crumb', x, y, z, { life: .45, size: .12, color: [.42, .40, .52], vx: 0, vy: -.5, vz: 0, fall: 10, spin: k });
        effects?.dust(x, y, z, 2, .75, .45);
      }
      if (p.returning && dt > 0) effects?.bits.add('spark', x, y, z, { life: .3, size: .18, color: VIOLET, vx: 0, vy: .3, vz: 0 });
    }
    trailAt = run.tick;
    const held = e.state === 'tell' && e.move === 'throw' &&
      run.marks.find(m => m.enemyId === e.id && m.block && m.due - m.flight > run.tick && m.due - m.flight - run.tick < 35);
    if (held && rocks.count < 2) {
      bones.RightHand.getWorldPosition(at);
      instance(rocks, rocks.count, at.x, at.y + .36, at.z, .88, .74, .92, .35, e.stateTick * .018, .32);
      rocks.setColorAt(rocks.count++, rockColor);
    }
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    fallenMantle.visible = !!story.shed && !story.parts?.mantle_back?.break && !whole;
    fallenArm.visible = !!story.arm && story.armSide !== 'r' && !whole;
    fallenRightArm.visible = !!story.arm && story.armSide === 'r' && !whole;
    if (story.shed && !whole) {
      const stored = sheds.get(run);
      if (stored) { shedAt = stored.at; shedFrom.copy(stored.from); shedEnd.copy(stored.to); }
      else if (!Number.isFinite(shedAt)) {
        shedAt = run.tick - 60;
        shedEnd.set((story.x ?? GUARDIAN.x) + 1.8, .65, story.z ?? GUARDIAN.z);
        sheds.set(run, { at: shedAt, from: shedFrom.clone(), to: shedEnd.clone() });
      }
      const k = Math.min(1, (run.tick + mix - shedAt) / 42);
      at.copy(shedFrom).lerp(shedEnd, k); at.y = THREE.MathUtils.lerp(shedFrom.y, shedEnd.y, k * k);
      fallenMantle.position.copy(at); fallenMantle.rotation.set(k * 1.7, k * 1.3, k * .9);
    }
    if (story.arm && !whole) {
      const arm = story.armSide === 'r' ? fallenRightArm : fallenArm;
      const band = story.armSide === 'r' ? 11 : 8;
      const missing = story.parts?.[story.armSide === 'r' ? 'forearm_r' : 'forearm_l']?.stage === 'broken';
      if (arm.userData.bandMissing !== missing) {
        arm.userData.bandMissing = missing;
        const source = arm.userData.originalIndex, color = arm.geometry.attributes.color;
        const index = missing ? source.filter(i => Math.round(color.getW(i) * 32) !== band) : source;
        arm.geometry.setIndex(new THREE.BufferAttribute(index, 1));
      }
      arm.position.set(story.arm.x, .85, story.arm.z);
      arm.rotation.set(Math.PI / 2, 0, story.arm.yaw);
    }
    ruins(run, e, mix);
    holes.count = 0;
    for (const h of story.holes ?? []) instance(holes, holes.count++, h.x, .018, h.z, 1.08, 1, .86, 0, holes.count * 2.4);
    holes.instanceMatrix.needsUpdate = true;
    crater.count = debris.count = 0;
    braceCrack.visible = false;
    for (const impact of impactsOf(run)) {
      if (impact.caught) {
        const age = run.tick + mix - impact.at;
        if (age < 210) {
          braceCrack.visible = true;
          braceCrack.position.set(impact.x, impact.y, impact.z);
          braceCrack.rotation.y = impact.id * 2.4;
          braceCrack.material.opacity = 1 - progress(75, 210, age);
        }
        continue;
      }
      const scale = 1.25;
      instance(crater, crater.count++, impact.x, impact.y + .025, impact.z, scale, 1, scale, 0, impact.id * 2.4);
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4 + impact.id, r = .70 + .22 * (i % 4), size = .18 + .065 * (i % 3);
        instance(debris, debris.count++, impact.x + Math.cos(a) * r, impact.y + size * .45, impact.z + Math.sin(a) * r,
          size * 1.5, size, size * 1.2, .3 * i, a, i * .45);
      }
    }
    crater.instanceMatrix.needsUpdate = debris.instanceMatrix.needsUpdate = true;
    chipsWave.count = 0; crackWave.visible = false;
    const rings = run.marks.filter(m => m.kind === 'ring' && m.move === 'stamp');
    const mark = rings.find(m => !m.done && m.due - run.tick <= 10) ?? rings.findLast(m => m.done && run.tick - m.due < 10);
    if (mark) {
      const k = THREE.MathUtils.clamp(1 - (mark.due - run.tick - mix) / 10, 0, 1);
      const r = THREE.MathUtils.lerp(mark.inner, mark.r, k);
      let n = 0;
      for (let i = 0; i < 36; i++) {
        const a = i * Math.PI / 18, x = mark.x + Math.sin(a) * r, z = mark.z + Math.cos(a) * r;
        if (Math.hypot(x, z) > 15) continue;
        const h = .23 + .45 * Math.sin(Math.PI * k);
        instance(chipsWave, chipsWave.count++, x, h * .45, z, .22 + .17 * (i % 3), h, .25, a, i, k);
        const b = a + .14, inner = r - .11, outer = r + .12, jag = (i % 3 - 1) * .17;
        const a0 = vec(mark.x + Math.sin(a) * inner, .03, mark.z + Math.cos(a) * inner);
        const a1 = vec(mark.x + Math.sin(a) * outer, .03, mark.z + Math.cos(a) * outer);
        const b0 = vec(mark.x + Math.sin(b) * (inner + jag), .03, mark.z + Math.cos(b) * (inner + jag));
        const b1 = vec(mark.x + Math.sin(b) * (outer + jag), .03, mark.z + Math.cos(b) * (outer + jag));
        for (const point of [a0, a1, b0, a1, b1, b0]) { point.toArray(crackVertices, n); n += 3; }
      }
      crackGeometry.setDrawRange(0, n / 3);
      crackGeometry.attributes.position.needsUpdate = true;
      crackWave.visible = n > 0;
    }
    chipsWave.instanceMatrix.needsUpdate = true;
    for (const mesh of [rocks, holes, chipsWave, crater, debris]) mesh.visible = mesh.count > 0;
  }
  // One golden ribbon follows the Keeper's leap, from the square to the brow.
  const segments = 24, ribbonAt = new Float32Array((segments + 1) * 6);
  const ribbonShape = new THREE.BufferGeometry();
  ribbonShape.setAttribute('position', new THREE.BufferAttribute(ribbonAt, 3));
  ribbonShape.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: segments + 1 }, (_, i) =>
    [0, i / segments, 1, i / segments]).flat(), 2));
  ribbonShape.setIndex(Array.from({ length: segments }, (_, i) =>
    [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat());
  const ribbon = new THREE.Mesh(ribbonShape, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: shared.uTime, uFade: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`${NOISE}
varying vec2 vUv; uniform float uTime, uFade;
void main() {
  float turbulence = fbm(vec2(vUv.x * 4., vUv.y * 12. - uTime * 5.));
  float flame = 1. - abs(vUv.x * 2. - 1. + (turbulence - .5) * .8) + (turbulence - .5) * 1.4;
  float a = smoothstep(.04, .42, flame) * smoothstep(0., .18, vUv.y) * (1. - smoothstep(.88, 1., vUv.y)) * uFade;
  vec3 c = mix(vec3(1.4, .21, .025), vec3(2.5, 1.25, .20), smoothstep(.24, .88, flame));
  gl_FragColor = vec4(c, a);
}`
  }));
  ribbon.frustumCulled = false;
  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4, 2.6), transparent: true, depthWrite: false }));
  // A soft halo round each eye: camera-facing quads, drawn a little toward the eye so the face never cuts them, added
  // light over the gold. Their size is in metres, so they read the same at any distance the shots take. A third quad
  // (kind 1) is the wound's: the broken shin's light while he is down on that knee (uWoundHalo: size, glow), one draw.
  const haloShape = new THREE.BufferGeometry(), haloAt = new Float32Array(36), haloCorner = [], haloKind = [];
  for (let i = 0; i < 3; i++) { haloCorner.push(-1, -1, 1, -1, 1, 1, -1, 1); haloKind.push(...Array(4).fill(i === 2 ? 1 : 0)); }
  haloShape.setAttribute('position', new THREE.BufferAttribute(haloAt, 3));
  haloShape.setAttribute('corner', new THREE.Float32BufferAttribute(haloCorner, 2));
  haloShape.setAttribute('kind', new THREE.Float32BufferAttribute(haloKind, 1));
  haloShape.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11]);
  const eyeGlow = { value: 0 }, haloSize = { value: EYE_HALO }, woundHalo = { value: new THREE.Vector2(0, 0) };
  const halos = new THREE.Mesh(haloShape, new THREE.ShaderMaterial({
    uniforms: { uGlow: eyeGlow, uSize: haloSize, uWoundHalo: woundHalo },
    vertexShader: /* glsl */`attribute vec2 corner; attribute float kind; uniform float uSize; uniform vec2 uWoundHalo;
      varying vec2 vCorner; varying float vKind;
      void main() {
        vCorner = corner; vKind = kind;
        vec4 at = modelViewMatrix * vec4(position, 1.);
        at.xy += corner * mix(uSize, uWoundHalo.x, kind);
        at.xyz *= 1. - mix(.3, .8, kind) / max(mix(.5, 1., kind), -at.z);
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: /* glsl */`uniform float uGlow; uniform vec2 uWoundHalo; varying vec2 vCorner; varying float vKind;
      void main() {
        float r = dot(vCorner, vCorner);
        float core = exp(-r * mix(40., 14., vKind)), halo = exp(-r * 6.) * (1. - smoothstep(.6, 1., r));
        gl_FragColor = vec4((vec3(1.6, 1.2, 2.4) * core + vec3(.5, .15, 1.25) * halo * .55) * mix(uGlow, uWoundHalo.y, vKind), 1.);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halos.name = 'Guardian eye halos'; halos.frustumCulled = false; halos.renderOrder = 2;
  world.add(...breakMeshes);
  world.add(ribbon, flash, halos, rocks, fallenMantle, fallenArm, fallenRightArm, settled, cores, held, chains, heart, shards, holes, chipsWave, crackWave, crater, debris, braceCrack);
  if (calmFace) world.add(calmFace, faceShade);
  for (const mesh of world.children) mesh.visible = false;


  function chips(p, count) {
    if (!effects) return;
    // Splinters of his own stone (his grey, not pale), half as many as the blows once threw, and down fast.
    for (let i = 0; i < Math.ceil(count / 2); i++) {
      const a = i * 2.39996 + count;
      effects.bits.add('crumb', p.x, p.y, p.z, { vx: Math.cos(a) * 1.8, vy: .4 + (i % 3) * .5, vz: Math.sin(a) * 1.8,
        size: .16 + (i % 4) * .08, life: 1.1, color: [.22, .22, .26], fall: 26, spin: a, floor: (guardian.y ?? 0) + .06, bounce: .15 });
    }
  }
  function reset() {
    previous = null; capeReady = false; blendKey = null; blendAge = blendLength = BLEND; wakeBits = finishBits = 0; catchBits = false; trailAt = -1; footReady = false; strideAt = -Infinity; footSerial = -1; lastPath = null;
    shedAt = -Infinity; faceLaid = null;
    if (calmFace) calmFace.visible = faceShade.visible = false;
    pendingHit = pendingPart = struckBone = flinch = null; uniforms.uStrikeAt.value.w = 0; uniforms.uStruckPiece.value = -1;
    cast = { key: null, state: null, from: 0, reached: 0 };
    for (const mesh of world.children) mesh.visible = false;
    for (const fall of detached.values()) { world.remove(fall.mesh); fall.mesh.geometry.dispose(); fall.mesh.material.dispose(); }
    detached.clear();
    chunkPoses.clear(); phaseRecords.clear(); chunks?.reset(); coreStones?.reset();
    settled.geometry.dispose(); settled.geometry = new THREE.BufferGeometry(); settledKey = '';
    model.position.set(0, 0, 0);
    resetBreaks(); scars.fill(0); shiver = 1;
    pose(kneel); showPieces({ shed: false, armLost: false });
  }
  /** The caught fist: the knuckles meet the braced spear (the clip's own fist, or the older pose's), sparks at tick 79. */
  function caughtFist(e, run, t, dt, fall = 1, push = progress(96, 110, t), ease = false) {
    if (t < 55 || t >= 119) return false;
    const h = run.hero, grasp = spearCatchPoint(run) ?? vec(h.x, h.y + 1.65, h.z);
    const target = group.worldToLocal(grasp.clone());
    target.y += .65 + 2.6 * (1 - fall) + 2.4 * push;
    // Over a clip the correction comes in until the fist meets the spear and goes out with the shove, never at once.
    const weight = ease ? progress(55, 79, t) * (1 - progress(104, 119, t)) : 1, before = weight < 1 ? save() : null;
    hand('Right', target.x, target.y, target.z);
    if (before) pose(before, save(), weight);
    if (t >= 79 && dt > 0 && !catchBits) {
      catchBits = true;
      effects?.sparks(grasp.x, grasp.y, grasp.z, 36, GOLD, 8);
      effects?.bits.add('star', grasp.x, grasp.y, grasp.z, { size: 3.2, life: .3, color: [4, 3, 1.5] });
      const knee = braceKneePoint(run) ?? h;
      effects?.dust(knee.x, h.y, knee.z, 26, 3.4, .48);
      leaveImpact(run, { x: knee.x, y: h.y, z: knee.z }, run.story.guardian.caught?.at ?? run.tick, true);
    }
    return true;
  }
  function attackPose(move, k, impact, t, e, run) {
    const wind = progress(0, .44, k), strike = impact ? 1 : progress(.76, 1, k);
    const w = wind * (1 - strike);
    if (move === 'fist') {
      hips(.35 + .7 * strike, .05 + .55 * strike, -.28 * w + .22 * strike);
      arm('Right', [-.25 - .55 * w, -.55 + 1.2 * w, -.6 * w + strike], [.15, -.65 + 1.65 * w, -.45 * w + strike]);
    } else if (move === 'sweep') {
      hips(.85 * wind, .06, -.42 * w + .48 * strike);
      const angle = -.28 + 1.18 * strike;
      const x = -Math.cos(angle), z = Math.sin(angle);
      arm('Right', [x, -.72, z], [x, -.72, z]);
    } else if (move === 'stamp') {
      hips(.35 * wind + .35 * strike, -.18 * w - .12 * strike, 0, -.06 * w);
      arm('Right', [-.7, -.8 + .5 * w, -.35], [.2, -.8, .2]);
      arm('Left', [.7, -.8 + .5 * w, -.35], [-.2, -.8, .2]);
    } else if (move === 'smash' || move === 'stomp') {
      hips(.4 + 2.15 * strike, .06 + .33 * strike);
      if (strike > 0) {
        for (const side of sides) {
          const sign = side === 'Left' ? 1 : -1;
          hand(side, sign * 1.55, THREE.MathUtils.lerp(10.5, .85, strike), THREE.MathUtils.lerp(.6, move === 'stomp' ? 4 : 2.7, strike));
        }
      } else for (const side of sides) {
        const sign = side === 'Left' ? 1 : -1;
        hand(side, sign * (3.3 - 1.6 * wind), 3.6 + 6.9 * wind, .2 + .4 * wind);
      }
    } else if (move === 'backhand') {
      hips(.4 + .4 * strike, .24, .30 * w - .30 * strike);
      arm('Right', [.65 * w - .9 * strike, -.3, .7], [.8 * w - .9 * strike, .1, .4]);
    } else if (move === 'throw') {
      // Tear low, haul the block behind the head, then let it go along the rule's fixed arc.
      const scoop = progress(0, .26, k) * (1 - progress(.5, .79, k));
      hips(.35 + 1.7 * scoop, .58 * scoop, -.20 * w);
      if (scoop > .4) {
        hand('Right', -.8, .9 + progress(.25, .53, k) * .9, 2.2);
        arm('Left', [.5, -.65, .55], [-.15, -.45, .8]);
      } else arm('Right', [-.5, -.5 + 1.4 * wind, -.7 * (1 - strike) + strike], [.15, -.5 + 1.4 * wind, -.35 + strike]);
    } else if (move === 'charge') {
      const span = run.tuning.colossus.charge.travel;
      const travel = THREE.MathUtils.clamp((t - e.stateTicks + span) / span, 0, 1);
      const leap = impact ? 0 : Math.sin(Math.PI * progress(.67, 1, travel));
      model.position.y = leap * 1.8;
      hips(.55 + .6 * strike, .42 + .25 * strike);
      for (const side of sides) {
        const sign = side === 'Left' ? 1 : -1;
        const swing = Math.sin(Math.min(1, travel / .67) * Math.PI * 3) * sign;
        arm(side, [sign * .38, -.8 + leap, .8 * swing], [-sign * .2, -.2 + leap, .9]);
      }
    }
  }
  let mapsChosen = false, chunksRequested = false, disposed = false, mapAge = 0, eyeAt = null;
  return {
    group, world, bones, materials: [skin], uniforms, reset, whole,
    /** The first material that takes the colossus maps (the skin, or the thrown stone for the whole body). */
    get mapped() { return mappedMaterials[0]; },
    get chunks() { return chunks; },
    /** Where each death clip lays him (group space): its head, the way the face looks, the parts' keyed offsets. */
    get death() { buildDeath(0); buildDeath(1); return death.map(({ name, head, face, crown, offset, caps }) => ({ name, head, face, crown, offset, caps: caps.length })); },
    // Each rigid piece's box in its bone's own space (the same in any pose) and that bone: { bone, box } by piece id.
    get pieceBounds() { return bounds; },
    async upgradeChunks(load) {
      if (chunksRequested || disposed) return;
      chunksRequested = true;
      const source = await load('./guardian-chunks.glb').catch(() => null);
      if (!source || disposed) return;
      chunks = makeGuardianChunks(source, chunkMaterial, guardian.y, { crumble: (p, r) => {
        chips(vec(p.x, guardian.y + .2, p.z), 6 + Math.round(r * 6));
        effects?.dustRing?.(p.x, guardian.y + .1, p.z, 8, .3 + r * .4, .9);
      }, local: entry => toBody(entry.piece_index) });
      world.add(chunks.mesh);
    },
    /** The largest gap so far between a planted foot's hold and its clip, in metres; reading it starts a new count. */
    feetGap() { const gap = feetGap; feetGap = 0; return gap; },
    /** The clip and frame of the last action played (tests read it). */
    action: () => lastAction,
    /**
     * The maps (from loadMaps) or null for plain stone, chosen once before the body is first warmed or drawn: a later
     * call changes nothing, so no program of a body in play ever changes. True when the maps went on.
     */
    useMaps(maps) {
      if (mapsChosen) return false;
      mapsChosen = true;
      if (!maps || disposed) return false;
      mapUniforms.uOcclusion.value = maps.occlusion;
      for (const material of mappedMaterials) {
        material.normalMap = maps.normal;
        material.normalScale.set(0, 0);
        material.needsUpdate = true;
      }
      return true;
    },
    updateMaps(real) {
      if (!mappedMaterials[0].normalMap || mapAge >= MAP_FADE) return;
      mapAge = Math.min(MAP_FADE, mapAge + real);
      const weight = smoothstep(0, MAP_FADE, mapAge);
      mapUniforms.uMapWeight.value = weight;
      for (const material of mappedMaterials) material.normalScale.set(weight, -weight);
    },
    dispose() { disposed = true; },
    event(ev, run) {
      if (ev.enemyType !== 'colossus') return;
      if (ev.type === 'hit') {
        const e = run.enemies.find(e => e.id === ev.id), h = run.hero;
        if (!e) return;
        if (ev.partAt) contact.set(ev.partAt.x, ev.partAt.y, ev.partAt.z);
        else if (Number.isFinite(ev.y)) contact.set(ev.x, ev.y, ev.z);
        else {
          const dx = h.x - e.x, dz = h.z - e.z, gap = Math.hypot(dx, dz) || 1;
          contact.set(e.x + dx / gap * e.radius, h.y + (ev.move === 'plunge' ? .6 : 1.2), e.z + dz / gap * e.radius);
        }
        pendingHit = contact;
        pendingPart = ev.part ?? null;
        // The side it came from, against his facing: the flinch turns him away from it.
        const side = e.fx * (contact.z - e.z) - e.fz * (contact.x - e.x);
        flinch = { name: side > 0 ? 'FlinchR' : 'FlinchL', age: 0 };
      } else if (ev.type === 'partCracked' || ev.type === 'partBroken') {
        chips(vec(ev.x, ev.y, ev.z), ev.type === 'partBroken' ? 14 : 5);
      } else if (ev.type === 'dustWave') {
        const ending = run.enemies.some(e => e.type === 'colossus' && e.state === 'finish');
        effects?.dustRing?.(ev.x, guardian.y + .2, ev.z, ending ? 20 : 48, 1.8, ending ? 4.2 : 8);
        // In the end the dust rolls out low over the stone toward the low eye, a bank of it that thins as it comes.
        if (ending && eyeAt && effects?.bits) {
          const dx = eyeAt.x - ev.x, dz = eyeAt.z - ev.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
          for (let i = 0; i < 20; i++) {
            const across = (i / 19 - .5) * 2, f = (i * .618) % 1, a = across * .7 + (f - .5) * .2;
            const cx = ux * Math.cos(a) - uz * Math.sin(a), cz = uz * Math.cos(a) + ux * Math.sin(a), s = 2.6 + 2 * f, r = 1.8 + 1.2 * f;
            effects.bits.add('stoneDust', ev.x + cx * r, guardian.y + .05 + .2 * f, ev.z + cz * r, {
              vx: cx * s, vy: .15 + .35 * f, vz: cz * s, size: .9 + .7 * f, grow: 1.6 + f, life: 1.05 + .4 * f,
              color: [.36, .40, .47], alpha: .32, drag: .9, spin: f - .5, long: 1.6 });
          }
        }
      } else if (ev.type === 'deathImpact' && deathReady) {
        // Shoulder, chest, head strike the stone a tenth of a second apart: each a burst of dust low along the ground
        // and the loose stones round it hop.
        const story = run.story.guardian, side = (story.collapse?.side ?? 'l') === 'r' ? 'Right' : 'Left';
        const bone = { shoulder: bones[side + 'Shoulder'], chest: bones.Spine2, head: bones.Head }[ev.part] ?? bones.Spine2;
        bone.getWorldPosition(at);
        const big = ev.part === 'chest' ? 1.3 : ev.part === 'head' ? .8 : 1;
        effects?.dustRing?.(at.x, guardian.y + .15, at.z, Math.round(26 * big), 1.4 * big, 4.6 * big);
        effects?.dust(at.x, guardian.y + .3, at.z, Math.round(18 * big), 3.6 * big, .9);
        effects?.stones?.(at.x, guardian.y, at.z, Math.round(10 * big));
        chips(vec(at.x, guardian.y + .4, at.z), Math.round(10 * big));
        // With the chest a bank of dust rises along the whole of where he will lie, thick and low: he settles flat on
        // his back inside it (END.settle), and it thins as he lies still.
        const e = run.enemies.find(x => x.id === ev.id);
        if (ev.part === 'chest' && e && effects?.bits) {
          const { a, b } = lyingBody(e, story.collapse?.side ?? 'l');
          // The veil between him and the eye, as at the wake's swap: many ragged puffs up to his height, thick for
          // the third of a second the settle takes, then falling apart.
          if (eyeAt) for (let i = 0; i < 32; i++) {
            const f = (i * .618) % 1, along = i / 31, hgt = .5 + (4.2 + .5 * along) * ((i * .41) % 1);
            const x = a.x + (b.x - a.x) * (along * 1.3 - .15), z = a.z + (b.z - a.z) * (along * 1.3 - .15);
            const dx = eyeAt.x - x, dz = eyeAt.z - z, l = Math.hypot(dx, dz) || 1, r = 2.6 + 1.2 * f;
            effects.bits.add('stoneDust', x + dx / l * r, guardian.y + hgt, z + dz / l * r, {
              vx: dx / l * (.6 + f), vy: -.15 - .2 * f, vz: dz / l * (.6 + f), size: 1.7 + 1 * f, grow: 1.6 + f, life: 1.05 + .4 * f,
              color: [.40, .41, .48], alpha: .76 - .03 * hgt, drag: 1.4, spin: f - .5, long: 1 });
          }
          for (let i = 0; i < 18; i++) {
            const f = (i * .618) % 1, along = i / 17, side = (f - .5) * 2;
            const x = a.x + (b.x - a.x) * (along * 1.2 - .1), z = a.z + (b.z - a.z) * (along * 1.2 - .1);
            const nx = -(b.z - a.z), nz = b.x - a.x, nl = Math.hypot(nx, nz) || 1;
            effects.bits.add('stoneDust', x + nx / nl * side * 2.2, guardian.y + .4 + 1.2 * f, z + nz / nl * side * 2.2, {
              vx: nx / nl * side * 1.2, vy: .5 + .4 * f, vz: nz / nl * side * 1.2, size: 2.4 + 1.2 * f, grow: 1.5, life: 1.25 + .35 * f,
              color: [.40, .42, .48], alpha: .62, drag: 1.4, spin: f - .5, long: 1.2 });
          }
        }
      } else if (ev.type === 'deathKnee' && deathReady) {
        for (const name of ['LeftLeg', 'RightLeg']) { bones[name].getWorldPosition(at); effects?.dustRing?.(at.x, guardian.y + .1, at.z, 10, .8, 2.2); }
      } else if (ev.type === 'blockLand') {
        leaveImpact(run, ev, ev.blockId);
      } else if (whole && ['shed', 'armLost', 'downed'].includes(ev.type)) {
        const story = run.story.guardian;
        startBreak(ev.type === 'shed' ? BREAK_CAPE : ev.type === 'armLost' ? (ev.side === 'r' ? 3 : 2) : story.limpLeg === 'l' ? 4 : 5, run);
      } else if (ev.type === 'shed') {
        shedAt = run.tick;
        bones.LeftShoulder.getWorldPosition(shedFrom);
        shedEnd.copy(shedFrom).add(worldDirection(vec(1.7, 0, -.5))); shedEnd.y = .62;
        sheds.set(run, { at: shedAt, from: shedFrom.clone(), to: shedEnd.clone() });
        chips(shedFrom, 12);
      } else if (ev.type === 'armLost') {
        chips(bones[ev.side === 'r' ? 'RightArm' : 'LeftArm'].getWorldPosition(at), 20);
      } else if (ev.type === 'stride') {
        const i = ev.foot % 2;
        if (footReady) {
          const p = bones[sides[i] + 'Foot'].getWorldPosition(vec());
          effects?.dust(p.x, group.position.y + .12, p.z, ev.turning ? 7 : 12, 2.5, .65);
          chips(vec(p.x, group.position.y + .12, p.z), ev.turning ? 2 : 5);
        }
      }
    },
    update(e, dt, t, run, camera) {
      const { state, move } = e, story = run.story.guardian, k = Math.min(1, t / Math.max(1, e.stateTicks));
      eyeAt = camera?.position ?? null;
      if (state !== previous && state === 'caught') catchBits = false;
      if (state !== previous && (state === 'kneel' || state === 'finish')) {
        joints.forEach((b, i) => { entry[i][0].copy(b.position); entry[i][1].copy(b.quaternion); });
        // The last picture stood on a rig moved back by its clip: carry it to the kneel's rig at the body's own place.
        rebase(entry, lastModel, { z: 0, yaw: 0 });
        Object.assign(lastModel, { z: 0, yaw: 0 });
      }
      const oldState = previous, mix = THREE.MathUtils.clamp(t - e.stateTick, 0, 1);
      previous = state;
      model.position.set(0, 0, 0);
      model.rotation.set(0, 0, 0);
      model.visible = state !== 'wake' || t >= (guardian.stillUntil ?? WAKE_SWAP);
      updateBreaks(run, dt, story, camera, e, t);
      showPieces(story);
      let power = story.shed ? 1.8 : .85, cracks = 1, action = null;
      // Swapped in for the kneeling statue in its pale look, he takes his own darker carved stone as he rises.
      uniforms.uWhole.value = state === 'wake' ? progress(guardian.stillUntil ?? WAKE_SWAP, WAKE_BURST + 56, t) : 1;
      if (state === 'wake') {
        pose(stand);
        body.visible = model.visible;
        if (t >= (guardian.stillUntil ?? WAKE_SWAP) && t < 224) {
          // The near hand bears the stone's weight on the coping before it breaks and the guardian rises.
          const rise = progress(WAKE_BURST, 224, t), plant = progress(WAKE_RELEASE - 2, WAKE_HAND, t);
          hips((1 + 2.05 * plant) * (1 - rise), (.20 + .34 * plant) * (1 - rise));
          for (let i = 0; i < 2; i++) { planted[i].copy(footTarget(i)); footYaws[i] = group.rotation.y; }
          applyFeet();
          if (rise < .65) hand('Left', 3.6, 2.36 - WAKE_FIST + 2.1 * (1 - plant) + 4 * progress(.15, .65, rise), 2.5);
          if (dt > 0 && t >= WAKE_HAND && !(wakeBits & 1)) {
            wakeBits |= 1;
            bones.LeftHand.getWorldPosition(at);
            effects?.dustRing?.(at.x, .7, at.z, 9, .6, 1.6);
            chips(vec(at.x, .98, at.z), 5);
          }
        }
        if (t >= (guardian.stillUntil ?? WAKE_SWAP) && t < WAKE_SETTLE) {
          // Out of the statue: first exactly where it sat, then over into the crouch.
          const crouch = save();
          statuePose();
          const k = progress(WAKE_RELEASE, WAKE_SETTLE, t);
          if (k > 0) pose(save(), crouch, k);
        }
        // Until the rules transfer the body to the square, visually take the last step into it.
        const destination = insideSquare(GUARDIAN, e.radius + .6);
        const travel = Math.hypot(destination.x - GUARDIAN.x, destination.z - GUARDIAN.z);
        model.position.z = travel * progress(222, 270, t);
        if (t >= 224) {
          for (let i = 0; i < 2; i++) {
            const step = progress(224 + i * 23, 247 + i * 23, t);
            planted[i].copy(footTarget(i, travel * step));
            planted[i].y += .65 * Math.sin(Math.PI * step);
            footYaws[i] = group.rotation.y;
          }
          group.updateMatrixWorld(true);
          applyFeet();
        }
        // Rising out of the dust he sheds the rest of it: thin falling streams from his shoulders and arms.
        if (dt > 0 && t >= WAKE_BURST + 2 && t < 240 && Math.floor(t / 5) !== streamAt) {
          streamAt = Math.floor(t / 5);
          for (const name of ['LeftShoulder', 'RightShoulder', streamAt % 2 ? 'LeftForeArm' : 'RightForeArm']) {
            bones[name].getWorldPosition(at);
            const f = (streamAt * .618) % 1;
            effects?.bits.add('stoneDust', at.x + (f - .5) * .6, at.y - .3, at.z + (f - .5) * .6, { vx: (f - .5) * .4, vy: -2.2, vz: (.5 - f) * .4,
              size: .7 + .5 * f, grow: 1.3, life: 1.1, color: [.40, .41, .48], alpha: .5 * (1 - progress(200, 240, t)), drag: .6, spin: f, long: 2.2 });
            effects?.bits.add('crumb', at.x, at.y - .2, at.z, { vx: (f - .5), vy: -.5, vz: (.5 - f), size: .1 + .1 * f, life: 1.2, color: [.42, .42, .48], fall: 12, spin: f * 6 });
          }
        }
        power *= progress(45, 130, t);
        power += 1.6 * (1 - progress(WAKE_BURST, WAKE_BURST + 14, t));
        if (dt > 0 && t >= WAKE_BURST && !(wakeBits & 2)) {
          wakeBits |= 2;
          for (const name of ['LeftHand', 'Hips', 'LeftUpLeg']) {
            bones[name].getWorldPosition(at); chips(at, 12);
            // Ragged low puffs, not one soft ball: a rolling ring at his foot, a few torn ones where the stone broke.
            effects?.dustRing?.(at.x, Math.min(at.y, .5), at.z, 12, 1, 2.6);
            effects?.dust(at.x, at.y, at.z, 10, 2.6, .6);
          }
        }
      } else if (deathReady && (state === 'kneel' || state === 'finish' || state === 'dead')) {
        // Down on one knee, then the death clip of the side he falls to (the rules fixed it as he knelt).
        buildDeath(deathSide(story));
        const d = deathOf(story), frame = state === 'kneel' ? 0 : state === 'finish' ? Math.min(frames(d.name), t / 2) : frames(d.name);
        play(d.name, frame / 30);
        // His eyes find the Keeper (the head turns to him), until the good knee gives way.
        const look = state === 'finish' ? progress(END.look, END.look + 24, t) * (1 - progress(END.knee - 10, END.knee + 16, t)) : 0;
        if (look > 0) {
          const saved = bones.Head.quaternion.clone();
          const to = group.worldToLocal(vec(story.landing?.x ?? run.hero.x, run.hero.y + 1.2, story.landing?.z ?? run.hero.z))
            .sub(group.worldToLocal(bones.Head.getWorldPosition(vec()))).normalize();
          const crown = vec(0, 1, 0).addScaledVector(to, -to.y).normalize();
          aim('Head', crown.x, crown.y, crown.z);
          bones.Head.quaternion.copy(saved.slerp(bones.Head.quaternion, look * .7));
        }
        const settled = save();
        if (state === 'kneel') pose(entry, settled, .12 + .88 * progress(0, 46, t));
        power = state === 'dead' ? 0 : state === 'kneel' ? .45 : .9 * (1 - progress(.39, .52, k));
        cracks = 1 + (state === 'dead' ? 1 : state === 'finish' ? progress(END.fall, END.fallUntil, t) : 0);
        uniforms.uFloorLight.value = state === 'dead' ? 1 : state === 'finish' ? progress(END.fall + 40, END.fallUntil, t) : 0;
        footReady = false;
      } else if (state === 'kneel' || state === 'finish' || state === 'dead') {
        const ending = state === 'dead' ? 1 : state === 'finish' ? progress(END.fall - 12, END.fallUntil, t) : 0;
        pose(stand, kneel, 1);
        bones.Hips.position.y -= (1.6 + 1.15 * ending) / model.scale.y;
        if (state === 'finish') {
          // Present the brow in front of the stone body for the airborne blow.
          turnInBody('Spine', vec(1, 0, 0), .36 * (1 - ending));
        }
        // After the blow, in the stillness, he lifts his head a little; at the look he bows it to the Keeper.
        const lift = state === 'finish' && story.collapse ? .3 * progress(END.slowUntil, END.gold, t) : 0;
        aim('Head', ending * -.3, .5 + lift, .8 - lift);
        // Before he falls he looks down at the Keeper who struck him.
        const look = state === 'finish' ? progress(END.look, END.look + 24, t) * (1 - progress(END.fall, END.fall + 30, t)) : 0;
        if (look > 0) {
          // aim() points the crown; the face looks across it. So the crown goes up, square to the line to the Keeper.
          const to = group.worldToLocal(vec(story.landing?.x ?? run.hero.x, run.hero.y + 1.2, story.landing?.z ?? run.hero.z))
            .sub(group.worldToLocal(bones.Head.getWorldPosition(vec()))).normalize();
          const crown = vec(0, 1, 0).addScaledVector(to, -to.y).normalize();
          aim('Head', THREE.MathUtils.lerp(ending * -.3, crown.x, look), THREE.MathUtils.lerp(.5 + lift, crown.y, look), THREE.MathUtils.lerp(.8 - lift, crown.z, look));
        }
        const settled = save();
        if (state === 'kneel') pose(entry, settled, .12 + .88 * progress(0, 46, t));
        else if (state === 'finish') pose(entry, settled, progress(0, 25, t));
        power = state === 'dead' ? 0 : state === 'kneel' ? .45 : .9 * (1 - progress(.39, .52, k));
        cracks = 1 + ending;
        footReady = false;
      } else if (state === 'move' || state === 'tired' && e.gait?.clip && e.gait.at >= run.tick - 1) {
        // He stands in his stance or walks and turns by whole steps of his clips, his head on the Keeper.
        if (oldState === 'wake') freeFeet();
        const step = gaitPose(e, run, mix);
        const delta = Math.atan2(run.hero.x - e.x, run.hero.z - e.z) - group.rotation.y;
        // A Keeper behind him is left to the next turn: the look fades out before it could flip sides.
        const look = Math.atan2(Math.sin(delta), Math.cos(delta)), keen = 1 - smoothstep(1.3, 2.1, Math.abs(look));
        const headTurn = THREE.MathUtils.clamp(look, -Math.PI / 7.2, Math.PI / 7.2) * keen;
        turnInBody('Spine', vec(0, 1, 0), THREE.MathUtils.clamp(look - headTurn, -.27, .27) * (step ? .5 : 1) * keen);
        turnInBody('Head', vec(0, 1, 0), headTurn);
        addFlinch(dt);
        blendInto('gait:' + (e.gait?.clip ?? 'stance'), dt);
        lockFeet(step?.table ?? null, step?.ticks ?? 0, dt);
        // Hand the planted feet to the blows' older footwork, so a blow starts from where he stands.
        for (let i = 0; i < 2; i++) {
          bones[sides[i] + 'Foot'].getWorldPosition(planted[i]);
          footYaws[i] = group.rotation.y + model.rotation.y;
        }
        footReady = true; footSerial = e.foot ?? 0; strideAt = -Infinity;
      } else if ((action = actionClip(e, run, t))) {
        // A blow, a stagger, the caught fist, the knee crash and the rise: their own clips, planted feet held.
        if (oldState === 'wake') freeFeet();
        actionPose(e, action);
        if (state === 'caught') caughtFist(e, run, t, dt, 1, progress(96, 110, t), true);
        addFlinch(dt);
        blendInto('act:' + action.name, dt);
        // An action clip without a contact table holds no foot: its steps are its own.
        lockFeet(action.table ?? { contacts: [[], []] }, action.frame * 2, dt);
        for (let i = 0; i < 2; i++) {
          bones[sides[i] + 'Foot'].getWorldPosition(planted[i]);
          footYaws[i] = group.rotation.y;
        }
        footReady = true; strideAt = -Infinity;
        power += state === 'tell' ? .8 + 1.5 * Math.min(1, action.frame / action.impact) : state === 'caught' ? .6 : .4;
      } else {
        pose(stand);
        if (oldState === 'wake') footReady = false;
        freeFeet();
        const attack = ['tell', 'strike', 'stuck', 'tired'].includes(state);
        const travelling = (state === 'tell' && ['smash', 'backhand', 'charge'].includes(move)) || state === 'caught';
        if (attack) {
          const time = move === 'throw' ? Math.round(run.tuning.colossus.throw.tell * (story.shed ? .85 : 1)) : e.stateTicks;
          const nextRelease = move === 'throw' ? run.marks.find(m => m.enemyId === e.id && m.block && m.due - m.flight >= run.tick) : null;
          const poseFraction = state === 'tell' ? nextRelease && t > time
            ? THREE.MathUtils.clamp(1 - (nextRelease.due - nextRelease.flight - run.tick) / run.tuning.colossus.throw.interval, 0, 1)
            : Math.min(1, t / Math.max(1, time)) : 1;
          attackPose(move, poseFraction, state !== 'tell', t, e, run);
          if (state === 'tired') {
            const end = save();
            pose(end, stand, progress(5, Math.min(47, e.stateTicks), t));
          }
          power += state === 'tell' ? .8 + 1.5 * poseFraction : .4;
        } else if (state === 'caught') {
          const lift = progress(24, 55, t), fall = progress(55, 79, t);
          const push = progress(96, 110, t), recover = progress(110, 145, t);
          hips((.35 + 1.70 * fall) * (1 - recover), (.12 + .48 * fall - .72 * push) * (1 - recover));
          if (!caughtFist(e, run, t, dt, fall, push)) arm('Right', [-.60, -.75 + 1.65 * lift * (1 - recover), -.40], [.15, -.7 + 1.6 * lift * (1 - recover), .2]);
          power += lift;
        } else if (state === 'stagger' || state === 'flinch') {
          const recoil = Math.sin(Math.PI * Math.min(1, k)) * .7;
          hips(.75 * recoil, -.9 * recoil, .35 * recoil, -.4 * recoil);
          for (const side of sides) arm(side, [side === 'Left' ? .8 : -.8, -.4, -.5], [0, -.8, -.4]);
          power += recoil * 2;
        } else {
          const sway = Math.sin((run.tick - strideAt) / 54 * Math.PI) || 0;
          hips(.35 + .14 * Math.abs(sway), .08);
          const delta = Math.atan2(run.hero.x - e.x, run.hero.z - e.z) - group.rotation.y;
          const look = Math.atan2(Math.sin(delta), Math.cos(delta));
          const headTurn = THREE.MathUtils.clamp(look, -Math.PI / 7.2, Math.PI / 7.2);
          const chestTurn = THREE.MathUtils.clamp(look - headTurn, -.27, .27);
          // Rotate the chest and everything attached to it; the neck has only 25 degrees.
          turnInBody('Spine', vec(0, 1, 0), chestTurn);
          turnInBody('Head', vec(0, 1, 0), headTurn);
          if (Number.isFinite(strideAt)) for (let i = 0; i < 2; i++) {
            const s = sides[i], a = i ? -sway : sway;
            arm(s, [i ? -.42 : .42, -.9, a * .28], [0, -.85, .25 + a * .22]);
          }
        }
        blendInto('act', dt);
        group.updateMatrixWorld(true);
        feet(e, run, t, travelling);
      }
      group.updateMatrixWorld(true);
      joints.forEach((b, i) => { finalPose[i][0].copy(b.position); finalPose[i][1].copy(b.quaternion); });
      // Torn free of the arm he left in the floor, he rears up with the stump raised, then lets it sink.
      if (whole && story.armPlanted && Number.isFinite(story.armAt)) {
        const age = run.tick - story.armAt + mix, w = progress(4, 24, age) * (1 - progress(96, 156, age));
        if (w > 0 && ['stuck', 'move', 'tired', 'tell'].includes(state)) {
          const name = (story.armSide === 'r' ? 'Right' : 'Left') + 'Arm', b = bones[name], saved = b.quaternion.clone();
          aimWorld(name, worldDirection(vec(story.armSide === 'r' ? -.55 : .55, .8, .35)));
          b.quaternion.copy(saved.slerp(b.quaternion, w));
          b.updateMatrixWorld(true);
        }
      }
      // The struck limb shivers for a third of a second.
      if (whole && struckBone && shiver < .35) {
        shiver += dt;
        struckBone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(vec(.8, 0, .6), .035 * Math.sin(shiver * 48) * Math.exp(-shiver * 9)));
        struckBone.updateMatrixWorld(true);
      }
      swingCape(dt);
      // From the break in the dust on, his parts are drawn instead of the one body.
      const parted = deathReady && showDeath(state === 'finish' || state === 'dead' ? deathOf(story) : null, state === 'dead' ? 1e4 : state === 'finish' ? t - DEATH_BREAK : -1);
      body.visible = model.visible && !parted;
      if (parted) {
        // Where the head lies now, and the ways its face and crown look (from the posed bones: as drawn).
        // (the head's middle: from the neck along the crown's way)
        const turn = bones.Head.getWorldQuaternion(new THREE.Quaternion());
        const head = bones.Head.getWorldPosition(vec()).add(vec(0, .75, 0).applyQuaternion(turn));
        const flat = (v, key) => { v.applyQuaternion(turn).setY(0); if (v.lengthSq() < 1e-6) v.set(1, 0, 0); v.normalize(); return { [key + 'x']: v.x, [key + 'z']: v.z }; };
        setFallenHead(run, head);
        setHeadRest(run, { x: head.x, z: head.z, ...flat(vec(-1, 0, 0), 'd'), ...flat(vec(0, 1, 0), 's'), tilt: .2 });
        partedHead = head;
      } else partedHead = null;
      lightHit();
      uniforms.uStrikeAt.value.w = Math.max(0, 1 - (e.flash + t - e.stateTick) / 9);
      if (struckBone && uniforms.uStrikeAt.value.w > 0) {
        struckBone.localToWorld(nearest.copy(strikeLocal));
        uniforms.uStrikeAt.value.set(nearest.x, nearest.y, nearest.z, uniforms.uStrikeAt.value.w);
      }
      bones.Head.getWorldPosition(brow);
      brow.add(worldDirection(vec(0, .45, .54)));
      if (state === 'finish' && story.collapse) {
        bones.Spine2.getWorldPosition(brow);
        brow.add(worldDirection(vec(0, .35, 1.1)));
      }
      setBrow(run, brow);
      // The violet goes out from the feet to the eyes, then the rest of it with the fall.
      const out = state === 'finish' ? progress(END.out, END.fall, t) : 0;
      if (state === 'finish' && story.collapse) power = .9 * (1 - progress(END.fall, END.fallUntil, t));
      uniforms.uBrow.value.set(brow.x, brow.y, brow.z, power);
      // The line rises from below his knees over his crown by three fifths of the way; then only his eyes burn, flare
      // once and go out last, just as the fall begins.
      const crown = out > 0 ? bones.Head.getWorldPosition(at).y + 1.4 : 0, below = group.position.y - .5;
      uniforms.uGuardian.value.set(power, 1, out > 0 ? below + Math.min(1, out / .6) * (crown - below) : -100, cracks);
      const last = progress(.6, 1, out), flare = 1 + 1.1 * Math.sin(Math.PI * Math.min(1, last / .55));
      // A broken head still has its stone face on him (a chunk, once they are loaded) until the fall.
      const eyes = state === 'dead' || pieceHidden(0) && !chunks || !model.visible ? 0
        : THREE.MathUtils.clamp(power, .3, 1.6) * .95 * (last < .55 ? flare : 1 - smoothstep(.55, 1, last));
      // Down on his knee his eyes burn brighter, so his bowed head is found at once from afar. The eyes stand .32 m
      // apart: each halo stays inside half of that, so two eyes read at fight distance, not one violet blob.
      const down = downedLight(e, t);
      // The whole statue's eyes are small and dim in the sockets (the accepted film): half the light, a smaller halo.
      // Close up his eyes bloom less: half the light within ten metres, all of it from thirty.
      const eyeNear = whole && camera ? .5 + .5 * smoothstep(10, 30, camera.position.distanceTo(bones.Head.getWorldPosition(at))) : 1;
      uniforms.uEyeGlow.value = eyeGlow.value = eyes * (1 + .9 * down) * (whole ? .28 * eyeNear : 1);
      haloSize.value = EYE_HALO * (1 + .2 * down) * (whole ? .5 : 1);
      // The broken shin's light, in the middle of its raw stone (drawn while the shin is broken and he is up from the end).
      const shin = PARTS[story.limpLeg === 'l' ? 'shin_l' : 'shin_r'].pieces[0], wound = down > .01 && bounds.has(shin)
        && (pieceHidden(shin) || whole && story.parts?.[story.limpLeg === 'l' ? 'shin_l' : 'shin_r']?.stage === 'broken');
      woundHalo.value.set(wound ? .95 : 0, wound ? 1.5 * down * (.75 + .25 * corePulse.value) : 0);
      halos.visible = eyes > .01 || wound;
      if (halos.visible) {
        for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) bones.Head.localToWorld(at.copy(EYE_HALOS[i])).toArray(haloAt, (i * 4 + k) * 3);
        if (wound) {
          const { bone, box } = bounds.get(shin);
          bone.localToWorld(box.getCenter(at));
          for (let k = 0; k < 4; k++) at.toArray(haloAt, (8 + k) * 3);
        }
        haloShape.attributes.position.needsUpdate = true;
      }
      scenery(run, dt, THREE.MathUtils.clamp(t - e.stateTick, 0, 1), e);
      if (partedHead) {
        // The calm face lit as it lies; in its shots the warm light of the Keeper's blade low across it from the crown.
        const head = partedHead, keeper = story.landing, face = headRest(run);
        faceLight.value.set(head.x, head.y, head.z, 1);
        if (state === 'finish' && t >= END.head - 2 && keeper && !story.keeperEnd) {
          const dx = keeper.x - head.x, dz = keeper.z - head.z, l = Math.hypot(dx, dz) || 1;
          faceWarm.value.set(head.x + dx / l * .8 + face.dx * .9, guardian.y + .95, head.z + dz / l * .8 + face.dz * .9, 1.5 * smoothstep(END.head - 2, END.head + 6, t));
        }
        // The whole statue's face in the crane's shot: the cool fill from its cut on; the sword's warmth as the Keeper
        // comes to the head and stands (his blade low at his side, toward the face).
        const shot = state === 'finish' && t >= END.head - 1 ? 1 : 0, drawn = state === 'finish' ? finishPose(run, run.hero, mix) : null;
        uniforms.uFaceFill.value.set(head.x, head.y, head.z, shot * .9);
        if (shot && drawn) {
          const toward = Math.atan2(head.x - drawn.x, head.z - drawn.z);
          uniforms.uFaceWarm.value.set(drawn.x + Math.sin(toward) * .7, drawn.y + .7, drawn.z + Math.cos(toward) * .7, .75 * smoothstep(END.keeper - 70, END.keeper + 10, t));
        } else uniforms.uFaceWarm.value.w = 0;
      } else uniforms.uFaceFill.value.w = uniforms.uFaceWarm.value.w = 0;
      hideBetween(camera, run, state);
      const finishing = state === 'finish';
      // In the end the Keeper stands whole in the dust of the fall: none of it veils him.
      const keeperDrawn = finishing ? finishPose(run, run.hero, mix) : null;
      if (keeperDrawn) effects?.keepClear?.({ x: keeperDrawn.x, y: keeperDrawn.y, z: keeperDrawn.z });
      ribbon.visible = finishing && t > 12 && t < 80;
      flash.visible = finishing && t >= END.strike && t < END.strike + 18;
      // A gold spark at the blow through the stillness, then the gold cracks run over the whole body.
      uniforms.uGold.value = finishing ? smoothstep(END.strike, END.strike + 20, t) * (1 - smoothstep(END.fall, END.fallUntil, t)) : 0;
      // The veins run out of the wound over the whole body in 1.2 s, fast at first: a spark at the wound in the stillness.
      const run_ = THREE.MathUtils.clamp((t - END.gold) / (END.look - END.gold), 0, 1);
      uniforms.uGoldReach.value = finishing ? .45 * smoothstep(END.strike, END.slowUntil, t) + 7.6 * (1 - (1 - run_) ** 1.7) : 0;
      if (ribbon.visible) {
        const tail = Math.max(0, t - 54);
        for (let i = 0; i <= segments; i++) {
          const f = i / segments, age = tail + (Math.min(60, t) - tail) * f;
          const p = finishPose(run, run.hero, age - e.stateTick, ribbonPose);
          const w = .35 * Math.sin(Math.PI * f);
          const j = i * 6;
          ribbonAt[j] = ribbonAt[j + 3] = p.x;
          ribbonAt[j + 1] = p.y + .9 - w; ribbonAt[j + 4] = p.y + .9 + w;
          ribbonAt[j + 2] = ribbonAt[j + 5] = p.z;
        }
        ribbonShape.attributes.position.needsUpdate = true;
        ribbon.material.uniforms.uFade.value = .9 * (1 - smoothstep(61, 80, t));
      }
      if (flash.visible) {
        const fade = 1 - smoothstep(60, 78, t);
        flash.position.copy(brow);
        flash.scale.setScalar(.10 + .40 * fade);
        flash.material.opacity = fade;
      }
      if (finishing && dt > 0 && t >= 60 && finishBits === 0) {
        finishBits = 1;
        effects?.sparks(brow.x, brow.y, brow.z, 45, GOLD, 11);
        effects?.bits.add('star', brow.x, brow.y, brow.z, { size: 5.5, life: .28, color: [4, 3.5, 2.5] });
        chips(brow, 14);
        effects?.dustRing?.(brow.x, guardian.y + .4, brow.z, 24, .6, 4);
      }
      if (finishing && dt > 0 && t >= END.fall && finishBits === 1) {
        finishBits = 2;
        for (const key of ['LeftShoulder', 'RightShoulder', 'Spine', 'LeftLeg']) chips(bones[key].getWorldPosition(at), 10);
        effects?.dustRing?.(group.position.x, guardian.y + .2, group.position.z, 34, 1.4, 6);
      }

    }
  };
}
