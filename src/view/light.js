// One sun, one sky, one air. Every material of a place is lit by the same few lines; the mood fills in the colours.
import * as THREE from 'three';
import { air } from './mood.js';

export const defaultWorld = new THREE.DataTexture(new Uint8Array(4), 1, 1);
defaultWorld.needsUpdate = true;
export const world = {
  uWorld: { value: defaultWorld },
  uArea: { value: new THREE.Vector4(0, 0, 1, 1) }
};
export const shared = {
  ...air, ...world,
  uTime: { value: 0 },
  // The shared lights start dark: a Vector4's w is 1 by default, and w is each light's strength.
  uFire: { value: new THREE.Vector4(0, 0, 0, 0) },
  // A small warm light on skin only (SKIN_LIGHT): the glowing shard in Tavi's hand, x, y, z and strength.
  uShard: { value: new THREE.Vector4(0, 0, 0, 0) },
  // The Dawn swallowed by the King (taking 3): one breath of rose light from his open ribs, far-reaching; x, y, z, strength.
  uRose: { value: new THREE.Vector4(0, 0, 0, 0) }
};

/** Per picture, for the parts that have no frame: reduced motion (view.js sets it before anything updates). */
export const viewState = { calm: false };

// ---------------------------------------------------------------- GLSL shared by everything
export const NOISE = /* glsl */`
float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash1(i), hash1(i + vec2(1, 0)), f.x), mix(hash1(i + vec2(0, 1)), hash1(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.3; a *= .5; } return s; }
`;

export const AIR = /* glsl */`
uniform vec3 uSun, uHorizonAway, uHorizonSun, uMiddleAway, uMiddleSun, uSkyTop, uHaloColor, uAureoleColor, uStormColor;
uniform vec3 uHorizonCurve; uniform vec4 uSkyHeights, uHalo, uAureole, uAirDensity, uAirHeight, uAirRay;
uniform float uStorm;
// The clear sky in one direction. Warm round the sun, lilac opposite, deep teal above.
vec3 skyColor(vec3 d) {
  vec2 sun = uSun.xz / max(length(uSun.xz), 1e-5);
  float h = max(d.y, 0.), s = dot(d, uSun), around = dot(normalize(d.xz + 1e-5), sun) * .5 + .5;
  vec3 horizon = mix(uHorizonAway, uHorizonSun, smoothstep(uHorizonCurve.x, uHorizonCurve.y, around));
  vec3 middle = mix(uMiddleAway, uMiddleSun, pow(max(around, 0.), uHorizonCurve.z));
  vec3 top = uSkyTop;
  vec3 c = mix(horizon, middle, smoothstep(uSkyHeights.x, uSkyHeights.y, h));
  c = mix(c, top, smoothstep(uSkyHeights.z, uSkyHeights.w, h));
  float m = max(s, 0.);
  return c + uHaloColor * (pow(m, uHalo.x) * uHalo.y + pow(m, uHalo.z) * uHalo.w) + uAureoleColor * pow(m, uAureole.x) * uAureole.y + uStormColor * uStorm;
}
// Air between the eye and a thing: distance turns into sky.
vec3 air(vec3 c, vec3 at) {
  vec3 way = at - cameraPosition; float far = length(way); vec3 d = way / far;
  float amount = 1. - exp(-pow(far * uAirDensity.x, uAirDensity.y) * mix(uAirDensity.w, uAirHeight.x, smoothstep(uAirHeight.y, uAirHeight.z, at.y)));
  d.y = max(d.y, uAirRay.x) * uAirRay.y + uAirRay.z;
  return mix(c, skyColor(normalize(d)), min(amount, uAirDensity.z));
}
`;

export const PAINT = /* glsl */`
uniform vec3 uSunlight, uSkylight, uBounce, uSide;
uniform vec4 uSunBands, uFillBand, uRim, uRimShade;
uniform vec3 uSunMix;
uniform vec4 uFire, uRose;
// Two soft bands of sun, a cool sky fill that still models the form, warm light back from the ground.
vec3 paint(vec3 albedo, vec3 n, vec3 v, float shade, float ao) {
  float nl = dot(n, uSun);
  float band = smoothstep(uSunBands.x, uSunBands.y, nl) * shade, top = smoothstep(uSunBands.z, uSunBands.w, nl) * shade;
  vec3 fill = mix(uBounce, uSkylight, n.y * .5 + .5) * (uFillBand.x + uFillBand.y * smoothstep(uFillBand.z, uFillBand.w, dot(n, uSide)));
  vec3 light = fill * ao + uSunlight * (band * uSunMix.x + top * uSunMix.y) * mix(uSunMix.z, 1., ao);
  float edge = pow(1. - max(dot(n, v), 0.), uRim.x) * smoothstep(uRim.y, uRim.z, dot(-v, uSun) * uRim.w + nl * uRimShade.x + uRimShade.y);
  return albedo * light + (albedo * .6 + .06) * uSunlight * edge * uRimShade.z * mix(uRimShade.w, 1., shade) * ao;
}
`;

export const WORLD = /* glsl */`
uniform sampler2D uWorld; uniform vec4 uArea;
vec2 worldUv(vec2 p) { return (p - uArea.xy) / uArea.zw; }
vec4 world(vec2 p) { return texture2D(uWorld, worldUv(p)); }
`;

// ---------------------------------------------------------------- toon material, built on Lambert so skins, maps and shadows just work
const LIT_VERTEX = /* glsl */`
#include <worldpos_vertex>
#if !defined( USE_SHADOWMAP ) && !defined( USE_ENVMAP ) && !defined( DISTANCE ) && !defined( USE_TRANSMISSION )
  vec4 worldPosition = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    worldPosition = instanceMatrix * worldPosition;
  #endif
  worldPosition = modelMatrix * worldPosition;
#endif
vAt = worldPosition.xyz;
`;

/**
 * options: vertex (extra code after begin_vertex), head (declarations for both), albedo (code that may change `diffuseColor.rgb`, `n`, `ao`),
 * after (code that may change `outgoingLight`), uniforms, fade (the material can turn to dust through uFade; only such a one discards),
 * normal (code before the vertex is placed, that may change `objectNormal`: a pose made in the shader turns the normals too),
 * skinMask (a GLSL expression, 0 to 1, that takes the place of the skin's hue test: for a skin the test cuts up),
 * retone (false: an old weathered skin: no day toning, and by night an even grey tone that keeps its own values, not the boy's).
 */
export function toon({ color = 0xffffff, map = null, vertexColors = false, side = THREE.FrontSide, transparent = false, fade = false, skin = false, skinMask = '', retone = true, head = '', vertexHead = '', normal = '', vertex = '', vertexEnd = '', albedo = '', after = '', uniforms = {}, key = '' } = {}) {
  const material = new THREE.MeshLambertMaterial({ color, map, vertexColors: false, side, transparent });
  if (vertexColors) material.defines = { STONE: 1 };
  // Skin (SKIN_LIGHT): a face keeps its own light. `skin: true` for all of it, 'attribute' for the share `_skin` gives
  // (the head, neck and hands of a body).
  if (skin) material.defines = { ...material.defines, SKIN_LIGHT: 1, ...(retone ? {} : { SKIN_KEEP: 1 }), ...(skin === 'attribute' ? { SKIN_ATTRIBUTE: 1 } : {}) };
  const own = { uFlash: { value: 0 }, ...(fade ? { uFade: { value: 1 } } : {}), ...uniforms };
  material.userData.uniforms = own;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vAt;
#ifdef STONE
attribute vec4 color; varying vec4 vStone;
#endif
#ifdef SKIN_ATTRIBUTE
attribute float _skin;
#endif
#ifdef SKIN_LIGHT
varying float vSkin;
#endif
uniform float uTime;
${NOISE}${WORLD}${head}${vertexHead}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
${normal}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef STONE
vStone = color;
#endif
#ifdef SKIN_ATTRIBUTE
vSkin = _skin;
#elif defined(SKIN_LIGHT)
vSkin = 1.;
#endif
${vertex}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${vertexEnd}`)
      .replace('#include <worldpos_vertex>', LIT_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vAt;
#ifdef STONE
varying vec4 vStone;
#endif
#ifdef SKIN_LIGHT
varying float vSkin;
#endif
uniform float uTime; uniform float uFlash; uniform vec4 uShard; ${fade ? 'uniform float uFade;' : ''}
${NOISE}${AIR}${PAINT}${WORLD}${head}`)
      .replace('#include <bumpmap_pars_fragment>', '#include <shadowmask_pars_fragment>\n#include <bumpmap_pars_fragment>')
      .replace('#include <lights_lambert_fragment>', '')
      .replace('#include <lights_fragment_begin>', '')
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <lights_fragment_end>', '')
      .replace('#include <aomap_fragment>', `
${fade ? 'if (uFade < 1. && hash1(floor(gl_FragCoord.xy)) > uFade) discard;' : ''}
vec3 n = normalize((vec4(normal, 0.) * viewMatrix).xyz), v = normalize(cameraPosition - vAt);
float ao = 1.; vec3 glow = vec3(0.);
#ifdef STONE
ao = mix(.30, 1., vStone.r);
#endif
${albedo}
#ifdef SKIN_LIGHT
// Skin a touch lighter and rosier, where the colour is skin's.
float gr = diffuseColor.g / max(diffuseColor.r, .001);
// Skin's hue only (linear colour): warm, its green between a sixth and two thirds of its red; scarlet cloth has
// almost no green, and dark brown hair is too dark.
float skinTone = smoothstep(.35, .6, (diffuseColor.r - diffuseColor.b) / max(diffuseColor.r, .001)) * smoothstep(.15, .3, diffuseColor.r)
  * smoothstep(.12, .2, gr) * (1. - smoothstep(.62, .75, gr));
${skinMask ? `skinTone = ${skinMask};` : ''}
diffuseColor.rgb *= mix(vec3(1.), vec3(1.08, 1.01, .98), skinTone * vSkin);
#endif`)
      .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', `
vec3 outgoingLight = paint(diffuseColor.rgb, n, v, getShadowMask(), ao) + glow;
${after}
if (uFire.w > 0.) {
  vec3 toFire = uFire.xyz - vAt;
  float d = length(toFire), falloff = max(0., 1. - d / 7.);
  float wrap = clamp((dot(n, toFire / max(d, .001)) + .35) / 1.35, 0., 1.);
  float fire = falloff * falloff * wrap * uFire.w;
  vec3 fireColour = vec3(2.4, .85, .22);
#ifdef SKIN_LIGHT
  // Warm light on skin is capped and stays the colour of skin, so a face never drowns in a fire close by.
  fire = mix(fire, .42 * fire / (.42 + fire), vSkin * skinTone);
  fireColour = mix(fireColour, vec3(1.45, .92, .62), vSkin * skinTone);
#endif
  outgoingLight += (diffuseColor.rgb + .08) * fireColour * fire;
}
if (uRose.w > 0.) {
  // The rose night: the Dawn pouring into his ribs lights the square, the statues and the Keeper from below and afar.
  vec3 toRose = uRose.xyz - vAt;
  float d = length(toRose), falloff = max(0., 1. - d / 24.);
  float wrap = clamp((dot(n, toRose / max(d, .001)) + .45) / 1.45, 0., 1.);
  float rose = falloff * falloff * wrap * uRose.w;
  vec3 roseColour = vec3(2.0, .75, 1.15);
#ifdef SKIN_LIGHT
  rose = mix(rose, .42 * rose / (.42 + rose), vSkin * skinTone);
#endif
  outgoingLight += (diffuseColor.rgb + .06) * roseColour * rose;
}
#ifdef SKIN_LIGHT
if (uShard.w > 0.) {
  // The shard's glow from below, warm and small: where the warmth of the farewell comes from.
  vec3 toShard = uShard.xyz - vAt;
  float sd = length(toShard), near = max(0., 1. - sd / 1.6);
  float sw = clamp((dot(n, toShard / max(sd, .001)) + .4) / 1.4, 0., 1.);
  outgoingLight += vSkin * skinTone * (diffuseColor.rgb + .03) * vec3(1.5, .82, .42) * near * near * sw * uShard.w;
}
// Its own light: a soft cool fill from the moon's side and a thin rim, so eyes, brows and mouth read in any light.
// It is the night's help: under a bright sun the face needs little of it, or it burns out to flat colour.
float needs = clamp(1.25 - dot(uSunlight, vec3(.3, .55, .15)), .12, 1.);
float moonSide = clamp(dot(n, uSun) * .6 + .4, 0., 1.);
#ifdef SKIN_KEEP
// An old man's weathered skin needs less of it: its own form and wrinkles carry it.
needs *= .55;
#endif
outgoingLight += vSkin * skinTone * diffuseColor.rgb * uSkylight * (.8 + 1.9 * moonSide) * needs;
outgoingLight += vSkin * skinTone * (diffuseColor.rgb * .5 + .05) * uSunlight * pow(1. - max(dot(n, v), 0.), 3.) * .35 * needs;
// By day a warm sun and the grade push skin to mustard: skin only, its light goes warm peach and a little less
// saturated, its shade a little cooler, and the edge between them softer.
float day = clamp(dot(uSunlight, vec3(.3, .55, .15)) - .5, 0., 1.);
#ifndef SKIN_KEEP
if (day > 0.) {
  float nlS = dot(n, uSun), litS = smoothstep(-.1, .3, nlS) * getShadowMask();
  outgoingLight += vSkin * skinTone * diffuseColor.rgb * uSunlight * (smoothstep(-.35, .12, nlS) - smoothstep(-.05, .2, nlS)) * .45 * day;
  float lumS = dot(outgoingLight, vec3(.3, .55, .15));
  vec3 toned = mix(lumS * vec3(.96, .92, 1.02), lumS * vec3(1.22, .93, .80), litS);
  outgoingLight = mix(outgoingLight, toned, vSkin * skinTone * .55 * day);
}
#endif
// By night the same boy, lit by night: the side toward the fire (or the shard, or the moon) stays warm but less
// saturated, the side away from it goes cool violet-grey, a soft edge between, so nose, cheek and eye socket have form.
// Warm light may colour him; it must not repaint him.
float night = 1. - smoothstep(.0, .25, day);
if (night > 0.) {
  vec3 key = uSun;
  // How much warm light really reaches him: 1 near a fire or the shard, 0 under the moon alone.
  float warmKey = 0.;
  if (uShard.w > 0.) {
    float sd = length(uShard.xyz - vAt);
    float sAmt = pow(max(0., 1. - sd / 1.6), 2.) * uShard.w;
    if (sAmt > .02) key = normalize(uShard.xyz - vAt);
    warmKey = smoothstep(.04, .3, sAmt);
  }
  if (uFire.w > 0.) {
    float fd = length(uFire.xyz - vAt);
    float fAmt = pow(max(0., 1. - fd / 7.), 2.) * uFire.w;
    if (fAmt > warmKey * .3) key = normalize(uFire.xyz - vAt);
    warmKey = max(warmKey, smoothstep(.06, .4, fAmt));
  }
  // The rose night (taking 3) reaches faces and hands too: it is a key light, and the night tone gives way to it.
  float rAmt = 0.;
  if (uRose.w > 0.) {
    rAmt = pow(max(0., 1. - length(uRose.xyz - vAt) / 24.), 2.) * uRose.w;
    if (rAmt > warmKey * .3) key = normalize(uRose.xyz - vAt);
    warmKey = max(warmKey, smoothstep(.06, .4, rAmt));
  }
  float roseKeep = 1. - .6 * smoothstep(.06, .4, rAmt);
  float litN = smoothstep(-.2, .45, dot(n, key));
  float lumN = dot(outgoingLight, vec3(.3, .55, .15));
#ifdef SKIN_KEEP
  // The old Keeper by night: grey-violet and weathered. Half his colour goes, evenly; the side away from the light
  // is a little darker and cooler; warm light keeps its colour only at the lit edge. Each texel keeps its own value,
  // so cheekbone, jaw and wrinkles stay.
  vec3 kGrey = mix(outgoingLight, lumN * vec3(.94, .9, 1.06), .5);
  kGrey *= mix(vec3(.8, .82, .94), vec3(1.), litN);
  kGrey = mix(kGrey, outgoingLight, warmKey * smoothstep(.8, 1., litN) * .4);
  outgoingLight = mix(outgoingLight, kGrey, vSkin * skinTone * night * roseKeep);
#else
  // Under the moon alone he stays the fair boy of the day seen in blue light: lighter, no brown; his shade a cool peach,
  // never chalk or violet-grey: anywhere in the vigil his skin keeps about the warmth it has by the shard (16b).
  vec3 litTone = mix(lumN * 1.6 * vec3(1.45, .94, .68), lumN * 1.22 * vec3(1.16, .95, .84), warmKey);
  vec3 shadeTone = mix(lumN * 1.1 * vec3(1.22, .88, .78), lumN * 1.02 * vec3(1.04, .87, .82), warmKey);
  vec3 tonedN = mix(shadeTone, litTone, litN);
  outgoingLight = mix(outgoingLight, tonedN, vSkin * skinTone * mix(.85, .7, warmKey) * night * roseKeep);
#endif
}
#endif
outgoingLight += diffuseColor.rgb * uStormColor * (uStorm * (.30 + .70 * max(n.y, 0.)));
outgoingLight = mix(outgoingLight, vec3(1.6, 1.45, 1.2), uFlash);
outgoingLight = air(outgoingLight, vAt);`)
      .replace('#include <envmap_fragment>', '');
  };
  material.customProgramCacheKey = () => [key, fade, skinMask, retone, head, vertexHead, normal, vertex, vertexEnd, albedo, after].join('|');
  return material;
}

/**
 * The sun's shadow of a body that a toon material poses in its shader: the same `vertexHead` and `vertex` code with the
 * same `uniforms`, so the shadow on the ground takes the same pose. `uTime` is shared with every toon material.
 */
export function depth({ vertexHead = '', vertex = '', vertexEnd = '', uniforms = {}, key = '' } = {}) {
  const material = new THREE.MeshDepthMaterial();
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTime: shared.uTime }, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\n${vertexHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${vertexEnd}`);
  };
  material.customProgramCacheKey = () => ['depth', key, vertexHead, vertex, vertexEnd].join('|');
  return material;
}

/** Old pale stone with moss on what faces up, its joints dark, its carvings able to glow. */
export const STONE = /* glsl */`
// A body that moves (the giant) sets STONE_AT to a point fixed on it, so its grain does not swim over it.
#ifndef STONE_AT
#define STONE_AT vAt
#endif
vec3 p3 = STONE_AT * .9;
float grain = vnoise(p3.xz * 2.6 + p3.y * 1.7) * .5 + vnoise(p3.xy * 5.1 + p3.z * 2.3) * .3 + vnoise(p3.zy * 11. + p3.x) * .2;
vec3 warm = vec3(.60, .51, .42), cold = vec3(.42, .415, .42);
diffuseColor.rgb = mix(cold, warm, smoothstep(.15, .85, vStone.g * .75 + grain * .35)) * (.80 + .34 * grain) * uTint;
// Worn edges catch light: where the surface turns quickly the stone is paler, as a painter would touch it.
float curve = length(fwidth(n)) / max(length(fwidth(vAt)), 1e-4);
// A sculpture with baked maps (NO_WORN) has its form in them: the touch would break on the map's creases and on the
// flat triangles of its light mesh into ragged pale patches.
#ifdef NO_WORN
curve = 0.;
#endif
diffuseColor.rgb *= 1. + .42 * smoothstep(1.6, 6.5, curve) * smoothstep(.2, .8, grain + .2) * smoothstep(60., 22., length(cameraPosition - vAt));
float damp = fbm(vAt.xz * .55 + vAt.y * .35) + (grain - .5) * .30 + (vnoise(vAt.xz * 9.) - .5) * .14;
float moss = smoothstep(.42, .66, n.y + (damp - .5) * 1.5 - .12) * smoothstep(.47, .56, damp + (1. - vStone.r) * .34 - (1. - min(uMoss, 1.)) * .13) * min(1., .7 + uMoss * .3) * step(.01, uMoss);
diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.11, .20, .055), vec3(.26, .32, .07), grain), moss);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .52, .26) * .7, vStone.b * .45);
float lit = vStone.b * uCarve;
glow = mix(vec3(1.25, .50, .10), vec3(1.9, 1.02, .34), lit) * lit * (1.05 + .15 * sin(uTime * 2.1 + vAt.x + vAt.y));
`;
/** Many still stones of plain stone() in one draw: each vertex carries its stone's tint and moss, and which of `carves`
 *  lights its carvings. bakeStones() makes it, fills those and keeps uCarves in step with the carves. */
export function stoneSet(carves) {
  const material = toon({
    vertexColors: true, key: 'stone-set', albedo: STONE,
    head: 'varying vec4 vLook; varying float vCarve;\n#define uTint vLook.rgb\n#define uMoss vLook.a\n#define uCarve vCarve\n',
    vertexHead: `attribute vec4 aLook; attribute float aSlot; uniform float uCarves[${carves.length}];\n`,
    vertex: 'vLook = aLook; vCarve = uCarves[int(aSlot + .5)];',
    uniforms: { uCarves: { value: carves.map(c => c.value) } }
  });
  material.userData.carves = carves;
  return material;
}
export function stone({ tint = 0xffffff, moss = 1, carve = { value: 0 }, ...rest } = {}) {
  return toon({
    vertexColors: true, key: 'stone', ...rest, albedo: STONE + (rest.albedo || ''),
    head: 'uniform vec3 uTint; uniform float uMoss; uniform float uCarve;\n' + (rest.head || ''),
    uniforms: { uTint: { value: new THREE.Color(tint) }, uMoss: { value: moss }, uCarve: carve, ...rest.uniforms }
  });
}
