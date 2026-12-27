// The wreck coast's picture (isle-shore), its blocks: the land of the rules drawn from the very GRID they walk (the
// beach, the bars, the field, the gut, the reef, the hole, the hall, the rocks), the decks of the wrecks, the tower and
// its three bells, the floater where the rules have it each tick; the isle's one sea carries the tide (water.js); the
// sand is dark and shining where the water has just been and dries behind it. The full picture (step C) replaces
// the blocks; the water, the bells and the floater stay.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOUNDS, CROWN, FLOATER, GRID, HALL, HOLE, LEDGE, MAST, TOWER, fineAt, land } from '../../../../levels/isle/shore/land.js';
import { BELLS, FIXED, notesOf } from '../../../../levels/isle/shore/index.js';
import { levels } from '../../../../levels/isle/shore/tide.js';
import { makeDepthTexture, seaGrid, tide, tideSea, TIDE } from './water.js';

/** The colours of the blocks, in the plain pictures' range (the ash takes most of their colour; the colour wave of the
 * shore's fire, when it comes, wakes them). The sea floor's own ground (dark, wet, rippled) is the shader's (FLOOR). */
const TINT = { sand: [.44, .41, .35], floor: [.3, .29, .3], reef: [.33, .31, .32], coral: [.4, .38, .39], rock: [.31, .3, .31],
  gut: [.12, .14, .16], deck: [.3, .26, .22], bell: [.42, .33, .2], floater: [.34, .3, .26], crown: [.29, .28, .31] };

/** The land as the rules walk it: GRID's own corners and triangles, 2 m and half a metre where the rules are fine. */
function landGeometry() {
  const parts = [];
  const cells = (x0, x1, z0, z1, step, skip) => {
    const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step), pos = [], tint = [], index = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step, z = z0 + j * step, y = land(x, z) ?? -20;
      pos.push(x, y, z);
      const role = y > 4.5 ? 'rock' : y > -.2 ? 'sand' : y > -3 ? 'floor' : y < -10 ? 'gut' : Math.abs(x - HOLE.x) < 9 && Math.abs(z - HOLE.z) < 9 ? 'coral' : 'reef';
      tint.push(...TINT[role]);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const cx = x0 + (i + .5) * step, cz = z0 + (j + .5) * step;
      if (skip?.(cx, cz)) continue;
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      // The rules' triangles: (a, b, c) where u + v <= 1, then (d, c, b) (land.js triangle).
      index.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('_tint', new THREE.Float32BufferAttribute(tint, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    parts.push(g.toNonIndexed());
  };
  // The coarse grid, leaving out the fine boxes, and each fine box on its own.
  const S = GRID.step;
  cells(BOUNDS.x0, BOUNDS.x1, BOUNDS.z0, BOUNDS.z1, S, (x, z) => !!fineAt(x, z));
  for (const F of GRID.fine) cells(F.x0, F.x1, F.z0, F.z1, F.step);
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

function thingsGeometry() {
  const parts = FIXED.map(p => block(p.x0, p.x1, Math.max(p.low, -6), p.top, p.z0, p.z1, TINT.deck));
  // The tower's posts and beam over its deck, the three bells hanging under it.
  parts.push(block(TOWER.x - 4.2, TOWER.x - 3.6, TOWER.deck, TOWER.deck + 4, TOWER.z - 4.9, TOWER.z - 4.3, TINT.deck));
  parts.push(block(TOWER.x + 3.6, TOWER.x + 4.2, TOWER.deck, TOWER.deck + 4, TOWER.z - 4.9, TOWER.z - 4.3, TINT.deck));
  parts.push(block(TOWER.x - 4.2, TOWER.x + 4.2, TOWER.deck + 3.6, TOWER.deck + 4, TOWER.z - 4.9, TOWER.z - 4.3, TINT.deck));
  for (const b of Object.values(BELLS)) {
    const g = new THREE.CylinderGeometry(b.r * .55, b.r * 1.05, b.high - b.low, 12).translate(b.x, (b.low + b.high) / 2, b.z).toNonIndexed();
    const n = g.attributes.position.count, t = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) t.set(TINT.bell, i * 3);
    g.deleteAttribute('uv');
    g.setAttribute('_tint', new THREE.BufferAttribute(t, 3));
    parts.push(g);
  }
  // The mast on its isle, and the hall's ruined walls are the land's.
  parts.push(block(MAST.x - .3, MAST.x + .3, MAST.nest, MAST.nest + 9, MAST.z - .3, MAST.z + .3, TINT.deck));
  parts.push(block(CROWN.x0 + 3, CROWN.x0 + 7, CROWN.y, CROWN.y + 1.2, CROWN.z0 + 2, CROWN.z0 + 6, TINT.bell));
  return mergeGeometries(parts);
}

/** The road the low sun lays on the wet floor: the straight line from the tower to the Dawn's hole. */
const ROAD = { a: [TOWER.x - 3, TOWER.z - 6], b: [HOLE.x + 5, HOLE.z + 4] };

/**
 * The ground's light. Above the sea's own line, the beach: pale, dry. At that line, a band of weed and shells: how high
 * the water comes before any bell. Below it, the sea floor: another ground, dark, wet, rippled, its thin streams and
 * pools holding the sky and the low sun, and a wet runnel on the straight line from the tower to the hole. Under the
 * water now, dark; on sand the water left lately, dark and drying.
 */
const FLOOR = /* glsl */`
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
vec3 wetGround = vec3(.11, .11, .145) * mix(.8, 1.12, rip * level0) * mix(.9, 1.08, n2);
diffuseColor.rgb = mix(diffuseColor.rgb, wetGround, seaFloor);
// Weed and shells at the line.
float band = 1. - smoothstep(.05, .16, abs(vAt.y - strand - .12) - .12);
float weed = band * smoothstep(.25, .55, n2) * tideMask(pXZ);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .075, .055), weed * .9);
float shell = band * step(.9, hash1(floor(pXZ * 2.7))) * top;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .53, .5), shell * .8);
// Streams and pools left by the sea, and the runnel on the road; only on the floor's flat, out of the water.
float pool = smoothstep(.7, .73, vnoise(pXZ * .07 + 3.));
float stream = 1. - smoothstep(.012, .03, abs(vnoise(pXZ * .028 + 11.) - .5));
vec2 rA = vec2(${ROAD.a[0].toFixed(1)}, ${ROAD.a[1].toFixed(1)}), rAB = vec2(${(ROAD.b[0] - ROAD.a[0]).toFixed(1)}, ${(ROAD.b[1] - ROAD.a[1]).toFixed(1)});
float rH = clamp(dot(pXZ - rA, rAB) / dot(rAB, rAB), 0., 1.);
float rOff = length(pXZ - rA - rAB * rH) + (vnoise(pXZ * .06) - .5) * 4.;
float road = (1. - smoothstep(.7, 1.5, rOff)) * smoothstep(0., .04, rH);
float shoreWater = max(max(pool, stream), road) * level0 * seaFloor * (1. - under);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .055, .07), shoreWater);
// Under the water now: dark. Sand the water left lately: dark, drying.
float drying = (1. - smoothstep(level, max(level + .05, uWetMax * tideMask(pXZ) + .1), vAt.y)) * (1. - under) * (1. - seaFloor);
diffuseColor.rgb *= mix(1., .62, max(under, drying * .9));`;

/** After the light: the wet floor and its water mirror the sky and the sun; the Dawn lights its hole, in rays. */
const FLOOR_LIGHT = /* glsl */`
{
  vec3 rS = reflect(-v, vec3(0., 1., 0.));
  float fres = .03 + .97 * pow(1. - max(v.y, 0.), 5.);
  vec3 skyR = skyColor(normalize(vec3(rS.x, max(rS.y, .03), rS.z)));
  float sunR = max(dot(rS, uSun), 0.), sh = getShadowMask();
  vec3 glint = uSunlight * (pow(sunR, 900.) * 14. + pow(sunR, 120.) * .3) * sh;
  float wetFilm = seaFloor * level0 * (1. - under);
  // The wet floor shines a little, the water in it mirrors.
  outgoingLight = mix(outgoingLight, skyR * .62 + glint, shoreWater * mix(.5, .9, fres));
  outgoingLight += (skyR * .1 * fres + glint * .12) * wetFilm * (1. - shoreWater);
  if (uDawn.w > 0.) {
    vec3 toD = uDawn.xyz - vAt; float dD = length(toD);
    float fallD = max(0., 1. - dD / 17.); fallD *= fallD;
    float wrapD = clamp((dot(n, toD / max(dD, .001)) + .25) / 1.25, 0., 1.);
    float angD = atan(vAt.z - uDawn.z, vAt.x - uDawn.x);
    float raysD = .45 + .55 * pow(.5 + .5 * sin(angD * 9. + vnoise(vec2(angD * 2.5, 1.)) * 5.), 3.);
    outgoingLight += vec3(1., .7, .32) * fallD * wrapD * raysD * 2.4 * uDawn.w * (1. - under);
  }
}`;

/** A weak warm shaft standing up out of the Dawn's hole, seen from the tower at low water: one draw, additive, a
 * plane that turns to the eye (as the fires' pillars do), soft at its edges and fading upward. */
function makeShaft(shared) {
  const geometry = new THREE.PlaneGeometry(2, 1, 1, 8).translate(0, .5, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { uOn: { value: 1 }, uTime: shared?.uTime ?? { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
varying vec2 vBeam; varying float vNear;
void main() {
  vBeam = position.xy;
  vec3 foot = (modelMatrix * vec4(0., 0., 0., 1.)).xyz;
  vec2 toward = cameraPosition.xz - foot.xz;
  float away = length(toward);
  vNear = mix(.35, 1., smoothstep(8., 40., away));
  vec2 across = away > .01 ? vec2(toward.y, -toward.x) / away : vec2(1., 0.);
  float width = mix(3.6, 5.5, position.y);
  vec3 p = foot + vec3(across.x * position.x * width, position.y * 46., across.y * position.x * width);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`
uniform float uOn, uTime; varying vec2 vBeam; varying float vNear;
void main() {
  float x = abs(vBeam.x), y = vBeam.y;
  float core = exp(-x * x * 9.), skirt = (1. - smoothstep(.05, 1., x)) * (1. - x);
  float shimmer = 1. + .12 * sin(y * 17. - uTime * .9);
  float fade = pow(1. - y, 2.2) * smoothstep(0., .12, y) * vNear * uOn;
  gl_FragColor = vec4((vec3(.62, .42, .17) * core + vec3(.26, .16, .06) * skirt) * shimmer * fade, 1.);
}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(HOLE.x, HOLE.y, HOLE.z);
  mesh.name = 'shore-shaft';
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return { mesh, on: material.uniforms.uOn };
}

let built = null;
const once = () => built ??= { land: landGeometry(), things: thingsGeometry() };

/** The shore's floor as its depth texture for the sea's colours (water.js), from the rules' land. */
const depthOnce = (() => { let t = null; return () => t ??= makeDepthTexture((x, z) => land(x, z) ?? -14); })();

export const shoreView = {
  name: 'shore',
  // The pillar of light of its fire before the Crown's bowl is lit.
  pillar: { x: (CROWN.x0 + CROWN.x1) / 2, y: CROWN.y, z: (CROWN.z0 + CROWN.z1) / 2 },
  fire: { x: (CROWN.x0 + CROWN.x1) / 2, y: CROWN.y + 1.5, z: (CROWN.z0 + CROWN.z1) / 2, reach: 230, box: { x0: BOUNDS.x0, z0: BOUNDS.z0, x1: BOUNDS.x1, z1: -300 } },
  foes: { crab: 4, drowned: 3, soldier: 1 }, files: ['husk', 'crab', 'drowned'],
  shapes: () => [{ geometry: once().things }],
  /** What the shore draws of its own all the time: the tide on the isle's sea, the floater where the rules put it. */
  build({ tinted, sea, shared }) {
    const group = new THREE.Group();
    group.name = 'shore-own';
    // The land, with its own light on it: dark and shining under the water and where the water has just been, drying.
    const wetMax = { value: 0 }, dawnOn = { value: new THREE.Vector4(HOLE.x, HOLE.y + 1.1, HOLE.z, 1) };
    const ground = new THREE.Mesh(once().land, tinted('shore-land', { head: `varying vec3 vTint; varying vec3 vN;\n${TIDE}uniform float uWetMax; uniform vec4 uDawn;\n`,
      uniforms: { ...tide, uWetMax: wetMax, uDawn: dawnOn }, albedo: FLOOR, after: FLOOR_LIGHT }));
    ground.name = 'shore-land';
    ground.castShadow = ground.receiveShadow = true;
    group.add(ground);
    // The isle's one sea carries the tide: its grid thicker over the bay, its face and depth from the rules.
    if (sea) {
      sea.geometry.dispose();
      sea.geometry = seaGrid(4);
      tideSea(sea, depthOnce());
    }
    // The isle's body lays a sea floor of its own over the bay (hearth's drawing): the shore's land takes its box.
    const root = () => { let r = group; while (r.parent) r = r.parent; return r; };
    const hideBody = () => root().traverse(o => {
      if (o.name !== 'isle-body' || o.userData.shoreCut) return;
      const p = o.geometry.attributes.position, v = new THREE.Vector3();
      o.updateWorldMatrix(true, false);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        if (v.z < BOUNDS.z1 - .5 && v.z > BOUNDS.z0 && Math.abs(v.x) < BOUNDS.x1) p.setY(i, p.getY(i) - 40);
      }
      p.needsUpdate = true;
      o.userData.shoreCut = true;
    });
    // The Dawn on its stone at the bottom of its hole: a small sun, warm gold, until it is taken.
    const dawn = new THREE.Mesh(new THREE.SphereGeometry(.55, 20, 12), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    dawn.position.set(HOLE.x, HOLE.y + 1.1, HOLE.z);
    dawn.name = 'shore-dawn';
    group.add(dawn);
    const shaft = makeShaft(shared);
    group.add(shaft.mesh);
    const floater = new THREE.Mesh(block(-FLOATER.beam / 2, FLOATER.beam / 2, -5, 0, -FLOATER.long / 2, FLOATER.long / 2, TINT.floater), tinted('shore-floater'));
    floater.name = 'shore-floater';
    floater.castShadow = floater.receiveShadow = true;
    group.add(floater);
    return {
      group,
      update(run) {
        hideBody();
        const s = notesOf(run);
        if (!s?.tide) return;
        const l = levels(s.tide);
        tide.uTide.value.set(l.ahead, l.behind, l.front, l.crest);
        // The highest the water stood lately, falling slowly: what lies between it and the water now is wet sand drying.
        wetMax.value = Math.max(l.behind, l.ahead, wetMax.value - 1 / (60 * 25));
        dawn.visible = s.dawn !== 'taken';
        // The Dawn's light while it lies there; its shaft full while the hole stands out of the water.
        dawnOn.value.w = dawn.visible ? 1 : 0;
        const over = levels(s.tide).ahead;
        shaft.on.value = dawn.visible ? 1 - .7 * Math.min(1, Math.max(0, (over - HOLE.rim) / 4)) : 0;
        shaft.mesh.visible = shaft.on.value > 0;
        const pose = s.floater.pose;
        if (pose) {
          floater.position.set(pose.x, pose.y, pose.z);
          floater.rotation.set(0, -pose.yaw - Math.PI / 2, 0);
        }
      }
    };
  },
  /** The gold light in the Dawn's hole (where to go, seen at low water from the bars); the Crown's bowl when lit. */
  lights(run) {
    const s = notesOf(run), out = [];
    if (s && s.dawn !== 'taken') out.push({ x: HOLE.x, y: HOLE.y + 2, z: HOLE.z, r: 16, strength: 2.6, color: [1, .8, .42], steady: true });
    return out;
  },
  /** The eye keeps out of the decks and the Crown Rock (the eye grid comes with the full picture). */
  eyeBlock(x, y, z) {
    if (x >= CROWN.x0 && x <= CROWN.x1 && z >= CROWN.z0 && z <= CROWN.z1 && y < CROWN.y + .5) return true;
    if (Math.abs(x - TOWER.x) <= 4.5 && z >= TOWER.z - 5 && z <= TOWER.z - 1 && y < TOWER.deck + .3 && y > TOWER.rock) return true;
    return false;
  }
};
export { LEDGE, HALL, TIDE };
