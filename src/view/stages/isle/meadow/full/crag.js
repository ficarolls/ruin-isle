// The crag's picture: its rock and grass from public/crag.glb (tools/rock), the waterfall and pool, the bowl (the
// court's breach wall and its heap are in breach.js). The rules (levels/isle/meadow/crag.js) say where one walks; the rock was cut to them.
import * as THREE from 'three';
import { buildDrawnRock } from './eyerock.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FALL, POOL, crag, nearCrag } from '../../../../../levels/isle/meadow/crag.js';
import { BOWL, CRAG_FLOOR } from '../../../../../levels/isle/meadow/land.js';
import { AIR, ASH, NOISE, toon } from '../../../../light.js';
import { air } from '../../../../mood.js';

/** Whether the land's own mesh leaves (x, z) to the crag's meshes. */
export const cragOwns = (x, z) => { if (!nearCrag(x, z)) return false; const c = crag(x, z); return c !== null && c >= CRAG_FLOOR; };

// The rock itself is public/crag.glb, made by tools/rock (the drawing's slabs traced, faceted, the way cut in): a near
// mesh for a computer, a lighter one for a phone, its occlusion baked into the vertex colour; and the grass skin on its
// tops with its hanging fringe, its three tones in the vertex colour.

/** Fine stone grain along the three axes, stretched along the dip of the slabs; paler where a facet edge turns out. */
const ROCK = /* glsl */`
// Each plane's own normal, from the position's derivative: the rock is drawn flat, its vertices shared in the file.
n = normalize(cross(dFdx(vAt), dFdy(vAt)));
if (dot(n, v) < 0.) n = -n;
// Three tones by the plane's own direction, as a painter lays them: what looks up is light, the side toward the meadow
// (whence the player looks) mid, the side away darker; grey with a little violet; the warm sun adds on top in paint().
vec3 bw = pow(abs(n), vec3(4.)); bw /= dot(bw, vec3(1.));
float grain = bw.x * rockGrain(DIP * vAt.zy) + bw.y * rockGrain(vAt.xz * .7) + bw.z * rockGrain(DIP * vAt.xy);
float close = smoothstep(70., 15., length(cameraPosition - vAt));
float toward = dot(normalize(n.xz + 1e-4), vec2(.48, .88)) * length(n.xz);
vec3 tone = mix(vec3(.245, .235, .275), vec3(.40, .39, .43), smoothstep(-.45, .55, toward));
tone = mix(tone, vec3(.50, .49, .53), smoothstep(.5, .85, n.y));
diffuseColor.rgb = tone * (.94 + (.05 + .10 * close) * (grain - .5) * 2.);
// Long edges a little lighter; the baked occlusion only deep in clefts and under overhangs, gently.
float curve = length(fwidth(n)) / max(length(fwidth(vAt)), 1e-4);
diffuseColor.rgb *= 1. + .25 * smoothstep(1.2, 5., curve);
ao = mix(.8, 1., smoothstep(.05, .35, vStone.r));
`;
const ROCK_HEAD = /* glsl */`
const mat2 DIP = mat2(.64, -.77, .77, .64);
float rockGrain(vec2 q) { return vnoise(q * vec2(.8, 3.2)) * .6 + vnoise(q * vec2(2.4, 9.)) * .4; }
`;
const GRASS = /* glsl */`
ao = 1.;
vec3 g0 = vec3(.15, .26, .05), g1 = vec3(.24, .36, .07), g2 = vec3(.34, .42, .09);   // the meadow's ground greens
diffuseColor.rgb = vStone.r < .25 ? g0 : vStone.r < .75 ? g1 : g2;
diffuseColor.rgb *= .88 + .24 * vnoise(vAt.xz * 1.3 + vAt.y);
// The goal of the first hour keeps a muted green in the pale hour: the least grey thing in the picture, not a bright one.
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15))), .5 * uAsh.x);
`;

export function makeCrag(file, phone) {
  const group = new THREE.Group();
  group.name = 'crag';
  const parts = {};
  file.scene.traverse(o => { if (o.isMesh) parts[o.name] = o; });
  const rock = new THREE.Mesh(parts[phone ? 'crag_phone' : 'crag_near'].geometry,
    toon({ vertexColors: true, key: 'crag-rock', head: ROCK_HEAD, albedo: ROCK, air: .7 }));
  const grass = new THREE.Mesh(parts.crag_grass.geometry, toon({ vertexColors: true, key: 'crag-grass', albedo: GRASS, ash: false, air: .7 }));
  // The packed file keeps its positions quantized under each node's own scale and offset: take those along.
  file.scene.updateMatrixWorld(true);
  for (const [mesh, part] of [[rock, parts[phone ? 'crag_phone' : 'crag_near']], [grass, parts.crag_grass]]) {
    part.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
  }
  rock.name = 'crag-rock'; grass.name = 'crag-turf';
  // The eye's rock round the way, from this very mesh (eyerock.js), laid between frames
  buildDrawnRock(parts.crag_near, () => new Promise(done => setTimeout(done, 0)));
  rock.castShadow = rock.receiveShadow = true;
  grass.receiveShadow = true;
  group.add(rock, grass);
  // The lowest tier (a phone, or any small device that needs it) draws the light rock and casts no shadow with it; the
  // rock keeps its own shadow otherwise (no twin: the swap would leave one behind).
  rock.userData.shadowTwin = 'own';
  const near = parts.crag_near, light = parts.crag_phone, seen = [[-50, -15], [-101.5, 3.1], [-45, -32], [-20, -20]];
  const use = part => { rock.geometry = part.geometry; part.matrixWorld.decompose(rock.position, rock.quaternion, rock.scale); };
  group.userData.tier = (tier, eye, far = []) => {
    const low = (tier?.index ?? tier) === 0;
    const away = low && eye && Math.min(...seen.map(([x, z]) => Math.hypot(eye.x - x, eye.z - z))) > 70;
    use(low ? light : near);
    rock.castShadow = !low;
    grass.visible = !away;
    for (const o of far) o.visible = !away;
  };
  return group;
}

/**
 * The waterfall out of the cleft and its pool. Before the meadow's fire the water hangs still and pale; the colour
 * wave sets it running (world.md: "течёт вода"), read from the same lit circles as the ash.
 */
export function makeWater(shared) {
  const group = new THREE.Group();
  const uniforms = { uTime: shared.uTime, uLive: shared.uLive, uLiveBox: shared.uLiveBox, uAsh: shared.uAsh, ...air };
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(FALL.width, FALL.top - POOL.water, 1, 24)
    .translate(0, (FALL.top + POOL.water) / 2, 0), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
varying vec2 vUv; varying vec3 vAt;
void main() {
  vUv = uv; vec3 p = position;
  // The fall leans out from the rock as it drops, and spreads at its foot.
  float drop = 1. - uv.y;
  p.x *= 1. + drop * .6;
  p.z += drop * drop * 1.4;
  vAt = (modelMatrix * vec4(p, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}`,
    fragmentShader: /* glsl */`
varying vec2 vUv; varying vec3 vAt; uniform float uTime;
${NOISE}${AIR}${ASH}
void main() {
  float live = uAsh.x > 0. ? liveAt(vAt.xz) : 1.;
  // Streaks that run down: still while the meadow is ash, running once its fire has lit it.
  float t = uTime * mix(.0, 1.6, live);
  float streak = vnoise(vec2(vUv.x * 9., vUv.y * 3. + t * 2.)) * .6 + vnoise(vec2(vUv.x * 23., vUv.y * 7. + t * 3.4)) * .4;
  float edge = smoothstep(0., .18, vUv.x) * smoothstep(1., .82, vUv.x);
  vec3 c = mix(vec3(.55, .66, .74), vec3(.92, .96, 1.), streak);
  c = ashen(c, vAt);
  float foam = smoothstep(.12, 0., vUv.y);
  c = mix(c, vec3(1.), foam * .7);
  // Close to the eye the falling water thins away: the eye may stand in it without the picture going white.
  float near = smoothstep(1.2, 4.5, distance(cameraPosition, vAt));
  gl_FragColor = vec4(air(c, vAt), edge * (.45 + .45 * streak + foam * .3) * near);
}`
  }));
  // Facing out of the cleft under the lip's root, toward the path.
  fall.position.set(FALL.x + .6 * .48, 0, FALL.z + .6 * .88);
  fall.rotation.y = Math.atan2(.48, .88);
  fall.renderOrder = 3;
  // The painting's second fall, picture only: out of the dark cleft left of the peak, from 30 m into the sea.
  const second = fall.clone();
  second.scale.set(.75, (30 - POOL.water) / (FALL.top - POOL.water), 1);
  second.position.set(-101.5, 0, 3.1);
  second.name = 'second-fall';
  group.add(second);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(POOL.r + .3, 32).rotateX(-Math.PI / 2).translate(POOL.x, POOL.water, POOL.z),
    new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
      fragmentShader: /* glsl */`
varying vec3 vAt; uniform float uTime;
${NOISE}${AIR}${ASH}
void main() {
  float live = uAsh.x > 0. ? liveAt(vAt.xz) : 1.;
  float d = length(vAt.xz - vec2(${FALL.x.toFixed(2)}, ${FALL.z.toFixed(2)}));
  float rings = .5 + .5 * sin(d * 5. - uTime * 4. * live);
  vec3 c = mix(vec3(.16, .3, .36), vec3(.5, .68, .74), rings * smoothstep(4., 0., d) * .6 + .2);
  gl_FragColor = vec4(air(ashen(c, vAt), vAt), .82);
}`
    }));
  pool.renderOrder = 2;
  group.add(fall, pool);
  return { group };
}

/**
 * The fire bowl on the high stack's north rim: a broad stone bowl on a step, cold and ashen until Flick goes in;
 * then a column of gold fire stands in it and warm air rises from it (the way of the first flight).
 */
// The cold bowl's thread of smoke: its height over the bowl and how far it leans down the wind at its top.
const SMOKE_TALL = 34, SMOKE_LEAN = 10;

export function makeBowl(stoneMaterial, kit) {
  const group = new THREE.Group();
  const profile = [[0, 0], [1.25, 0], [1.4, .35], [1.1, .6], [1.25, .75], [2.1, 1.25], [2.25, 1.5], [2.0, 1.55], [1.6, 1.25], [0, 1.15]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  // Its stone carries its colour (stone(): r light, g warmth, b the burnt tint and the glow): the rim and the drum the
  // court's stone, the inside burnt black with ash, its embers glowing the sacred gold while the fire burns (uCarve).
  const lathe = new THREE.LatheGeometry(profile, 12), colour = new Float32Array(lathe.attributes.position.count * 4);
  for (let i = 0; i < lathe.attributes.position.count; i++) colour.set(i % profile.length >= 8 ? [.08, .15, .7, 1] : [1, .45, 0, 1], i * 4);
  lathe.setAttribute('color', new THREE.BufferAttribute(colour, 4));
  const bowl = new THREE.Mesh(lathe, stoneMaterial);
  bowl.castShadow = bowl.receiveShadow = true;
  const drum = new THREE.CylinderGeometry(2.9, 3.2, .5, 8).translate(0, -.2, 0);
  drum.setAttribute('color', new THREE.BufferAttribute(new Float32Array(drum.attributes.position.count * 4).map((_, i) => [1, .45, 0, 1][i % 4]), 4));
  const step = new THREE.Mesh(drum, stoneMaterial);
  step.receiveShadow = true;
  group.add(step, bowl);
  const fireUniforms = { uTime: kit.shared.uTime, uNightGlow: kit.shared.uNightGlow, uLit: { value: 0 } };
  // the embers burn as the fire does
  if (stoneMaterial.userData.uniforms) stoneMaterial.userData.uniforms.uCarve = fireUniforms.uLit;
  // The fire: broad ribbons that turn upwards round each other, orange at their edges and tips, gold inside, white
  // only in a small heart at the root; one sees through them. Exposure low enough that it keeps its colour.
  const ribbons = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.PlaneGeometry(1.7, 5.2, 1, 20).translate(0, 2.6 + 1.1, 0).rotateY(i / 6 * Math.PI);
    const seed = new Float32Array(g.attributes.position.count).fill(i);
    g.setAttribute('aRibbon', new THREE.BufferAttribute(seed, 1));
    ribbons.push(g);
  }
  const fire = new THREE.Mesh(mergeGeometries(ribbons), new THREE.ShaderMaterial({
    uniforms: fireUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
uniform float uTime, uLit; attribute float aRibbon; varying vec2 vUv; varying float vUp; varying float vSeed;
void main() {
  vUv = uv; vSeed = aRibbon; vec3 p = position; vUp = uv.y;
  // Each ribbon twists as it rises and leans with its own sway; the whole grows with the fire.
  float turn = vUp * (2.2 + .4 * sin(aRibbon * 2.1)) + uTime * (.9 + .15 * aRibbon);
  float c = cos(turn), s = sin(turn);
  p.xz = mat2(c, -s, s, c) * p.xz * (1. - .55 * vUp);
  p.x += sin(uTime * 2.3 + aRibbon * 1.7 + vUp * 4.) * .35 * vUp;
  p.y = 1.1 + (p.y - 1.1) * uLit * (.8 + .25 * sin(uTime * 3.7 + aRibbon));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`
uniform float uTime, uLit, uNightGlow; varying vec2 vUv; varying float vUp; varying float vSeed;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float across = abs(vUv.x - .5) * 2.;
  // A tongue: thick at its middle, frayed at its edges by noise that runs upwards, thinning to a point at the top.
  float fray = n(vec2(vUv.x * 4. + vSeed * 3., vUp * 6. - uTime * 2.6)) * .55 + n(vec2(vUv.x * 9., vUp * 13. - uTime * 4.1)) * .45;
  float tongue = smoothstep(1., .25, across + vUp * .7 - fray * .45) * (1. - smoothstep(.55, 1., vUp));
  vec3 gold = vec3(1.05, .62, .16), orange = vec3(.95, .32, .06), heart = vec3(1.25, 1.1, .8);
  vec3 c = mix(gold, orange, smoothstep(.2, .9, across + vUp * .6));
  c = mix(c, heart, smoothstep(.35, 0., vUp) * smoothstep(.5, 0., across) * .8);
  gl_FragColor = vec4(c * tongue * uLit * (.32 * uNightGlow), 1.);
}`
  }));
  fire.renderOrder = 3;
  group.add(fire);
  // The cold bowl's thread: one thin line of pale smoke leaning in the wind, with a rare gold spark climbing it, seen
  // from the court, the meadow and every rest of the way up. The way to the fire; it goes when the fire burns.
  const smokeUniforms = { uTime: kit.shared.uTime, uSmoke: { value: 1 } };
  // One strip that always turns to the eye round its upright: a column of smoke, never a flat card seen edge on.
  const smoke = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 48).translate(0, .5, 0), new THREE.ShaderMaterial({
    uniforms: smokeUniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
uniform float uTime; varying vec2 vUv; varying float vUp;
void main() {
  vUv = uv; vUp = uv.y;
  float up = vUp;
  // Its spine: up over the bowl, leaning down the wind as it climbs, wavering slowly.
  vec3 spine = vec3(up * up * ${SMOKE_LEAN.toFixed(1)} + sin(uTime * .45 + up * 6.) * .7 * up,
    1.2 + up * ${SMOKE_TALL.toFixed(1)}, sin(uTime * .35 + up * 4.5 + 1.3) * .6 * up);
  // Thin at the bowl, spreading as it rises.
  float wide = .7 + up * 3.6;
  vec4 at = modelMatrix * vec4(spine, 1.);
  vec3 toEye = cameraPosition - at.xyz; toEye.y = 0.;
  vec3 side = normalize(cross(vec3(0., 1., 0.), normalize(toEye + vec3(1e-4, 0., 0.))));
  at.xyz += side * position.x * wide;
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
    fragmentShader: /* glsl */`
uniform float uTime, uSmoke; varying vec2 vUv; varying float vUp;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float across = abs(vUv.x - .5) * 2.;
  // Puffs that climb and come apart: soft at its sides, broken up more the higher it goes.
  float puff = n(vec2(vUv.x * 2.5, vUp * 9. - uTime * .35)) * .6 + n(vec2(vUv.x * 6., vUp * 22. - uTime * .8)) * .4;
  float body = smoothstep(1., .1, across + (puff - .5) * (.5 + vUp)) * smoothstep(0., .05, vUp) * (1. - smoothstep(.6, 1., vUp));
  body *= .55 + .45 * puff;
  vec3 c = vec3(.84, .81, .88);
  // A gold spark now and then, climbing the thread: one at a time, about every six seconds.
  float cycle = fract(uTime / 6.3), at = cycle * .7 + .02;
  float spark = smoothstep(.012, 0., abs(vUp - at)) * smoothstep(.12, 0., across) * step(cycle, .5) * (1. - cycle * 2.);
  c = mix(c, vec3(2.2, 1.45, .45), spark);
  gl_FragColor = vec4(c, max(body * .55, spark) * uSmoke);
}`
  }));
  smoke.renderOrder = 3;
  smoke.frustumCulled = false;
  group.add(smoke);
  group.position.set(BOWL.x, BOWL.y, BOWL.z);
  let lit = 0;
  return {
    group,
    reset(run) {
      lit = run.lit?.includes('meadow') ? 1 : 0; fireUniforms.uLit.value = lit;
      smokeUniforms.uSmoke.value = 1 - lit; smoke.visible = !lit;
    },
    update(run, { dt }) {
      // Flick's jump: the fire takes two seconds after he goes in, and grows over two more.
      const want = run.lit?.includes('meadow') ? 1 : 0;
      lit += Math.sign(want - lit) * Math.min(Math.abs(want - lit), (dt || 0) / 2);
      fireUniforms.uLit.value = lit;
      smokeUniforms.uSmoke.value = 1 - Math.min(1, lit * 3);
      smoke.visible = smokeUniforms.uSmoke.value > .01;
      if (lit > .05) kit.shared.uFire.value.set(BOWL.x, BOWL.y + 2, BOWL.z, lit * 1.2);
    }
  };
}
