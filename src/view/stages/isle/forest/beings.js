// The forest's beings in the picture (isle-forest's own file; the land and light are isle-wood's in index.js): Old
// Antler and Pip from their files, the scene of the power (its eye and Tavi's pose).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { EMBER, FLOOR, GLADE, PIP, land } from '../../../../levels/isle/forest/land.js';
import { BOARD_ID, ROOTS, TORCHES, points } from '../../../../levels/isle/forest/antler.js';
import { sample } from '../../../../levels/isle/forest/antlerPath.js';
import { GLOW_FLAME, auraMaterial } from '../../../flick.js';
import { HOURS } from '../mood.js';
import { shared } from '../../../light.js';
import { BARK_WINDOW } from '../../../glows.js';
import { GLADE_DRY } from '../../../../levels/isle/forest/toys.js';

export const ANTLER_PROPS = {
  head: 'varying float vSick; varying float vEyes; varying float vPiece; uniform float uSick; uniform vec3 uBurnt;\n',
  vertexHead: 'attribute float _sick; attribute float _eyes; attribute float _piece;\n',
  vertex: 'vSick = _sick; vEyes = _eyes; vPiece = _piece;\n',
  albedo: `
float pk = floor(vPiece + .5);
if (pk > .5 && pk < 3.5 && uBurnt[int(pk) - 1] > .5) discard;
if (pk < -.5 && pk > -3.5 && uBurnt[int(-pk) - 1] < .5) discard;
diffuseColor.rgb = vStone.rgb; ao = 1.;
glow += smoothstep(.7, 1., vSick) * vec3(.8, .35, 1.6) * .5 * uSick;
glow += vEyes * vec3(1.9, 1.3, .4) * (1. - uSick);`
};

// ---------------------------------------------------------------- the view


// ---------------------------------------------------------------- the scene of the power

/**
 * Seconds of the scene of the power, a beat each, with the White Flame's own motions (public/whiteflame.glb): it peeks
 * from the hollow, steps out, looks Flick up and down, turns its back on him, bows to Tavi, goes along his arm into the
 * blade; the sword is lifted and held. The rules' lines fall in them (script.js FLAME: hello .87 s, rude 3.33 s, gone before the lift; the
 * blade 5.2 s); the rules hold Tavi FLAME.ticks (408): `end` is the same.
 */
export const SCENE = { out: 1, look: 1.9, turn: 2.9, bow: 3.85, blade: 5.2, top: 5.75, end: 408 / 60 };
/** Each beat's motion and the share of its clip it plays (the clips are made longer than the beats). */
const BEATS = [[0, 'Peek', 1.4], [SCENE.out, 'StepOut', 1.6], [SCENE.look, 'LookOver', 1.6], [SCENE.turn, 'TurnBack', 1.2],
  [SCENE.bow, 'Bow', 1.8], [SCENE.blade, 'IntoBlade', 1.2], [SCENE.top, 'Idle', 0]];
const beatAt = t => { let i = 0; while (i + 1 < BEATS.length && t >= BEATS[i + 1][0]) i++; return i; };
const sceneTime = (s, mix = 0) => (s.flameTick + mix) / 60;
const ease = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
const lerp3 = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
/** The drawn burning tree at the hollow's height (isle-wood's EmberTrunk, measured from public/forest.glb): its middle
 *  and its bark's distance from it, 1-1.2 m round. */
const TRUNK = { x: EMBER.x + .05, z: EMBER.z + .1, r: 1.12 };
/** Where the hollow of the burning tree faces: toward the hero in the scene, else east (the road comes from there). */
function hollowOf(run) {
  const h = run.hero, s = run.part === 'forest' ? run.story : null;
  const dx = s?.flame === 'scene' ? h.x - TRUNK.x : 1, dz = s?.flame === 'scene' ? h.z - TRUNK.z : 0, d = Math.hypot(dx, dz) || 1;
  return { fx: dx / d, fz: dz / d, x: TRUNK.x + dx / d * TRUNK.r, y: FLOOR + 1.7, z: TRUNK.z + dz / d * TRUNK.r };
}

/**
 * The scene's stage, fixed by where Tavi stands: D toward the hollow, S the free side across it (chosen once by the
 * eye rule). The two flames stand side by side across D at the height of his face, between him and the tree, so the
 * dark trunk with its glowing hollow is the calm ground behind them (the shore's meeting: near, a long lens, dark
 * behind). An eye for each beat.
 */
let sideOf = null, flameYaw = null;
function stageOf(run, blocked = sideOf?.blocked ?? (() => false)) {
  const h = run.hero, o = hollowOf(run), dx = o.x - h.x, dz = o.z - h.z, d = Math.hypot(dx, dz) || 1, D = { x: dx / d, z: dz / d };
  const y = h.y + 1.45;
  if (!sideOf || sideOf.story !== run.story) {
    const free = side => [1.2, 2, 2.8].every(k => !blocked(h.x + D.x * .4 - D.z * side * k, y, h.z + D.z * .4 + D.x * side * k));
    sideOf = { story: run.story, side: free(1) ? 1 : free(-1) ? -1 : 1, blocked };
  }
  const S = { x: -D.z * sideOf.side, z: D.x * sideOf.side };
  const at = (k, j, up = 0) => ({ x: h.x + D.x * k + S.x * j, y: y + up, z: h.z + D.z * k + S.z * j });
  // Between him and the bark (it stands some 1.5 m before him when the scene begins, FLAME.near 2.6 from the tree).
  const gap = Math.max(.9, Math.hypot(o.x - h.x, o.z - h.z)), k = Math.min(1.05, gap * .55);
  const M = at(k, .35);
  const flick = at(k, .35 - .4), white = at(k, .35 + .4, -.15);
  return {
    h, o, D, S, M, flick, white,
    // Open over his clear shoulder. On the other side the shaft of the spear on his
    // back cuts right across the hollow and Flick, even when the camera itself is free.
    hollowEye: at(-.45, .85 * sideOf.side, .08),
    // StepOut: the two flames from behind Tavi's shoulder, the trunk and its hollow behind them.
    twoEye: at(-.5, 1.1 * sideOf.side, .2),
    // LookOver: over Flick's shoulder onto the White Flame looking him over.
    // (from the tree's side, so Flick stands at the frame's edge and Tavi watches behind the White Flame)
    lookEye: { x: flick.x - S.x * .9 + D.x * .35, y: y + .1, z: flick.z - S.z * .9 + D.z * .35 },
    // TurnBack: over the White Flame's turned back onto Flick's face as he is snubbed.
    backEye: { x: white.x + S.x * 1.1 - D.x * .7, y: y + .1, z: white.z + S.z * 1.1 - D.z * .7 },
    // Look past his shoulder so the bow falls against the dark bark and
    // Flick clears the bright mushroom. Cut wider for the whole lit blade.
    bowEye: at(-.75, 2.65, .05),
    liftEye: at(.75, 2.65, .55),
    hand: at(.35, .25, -.35),
    tip: at(.3, 0, 1.15)
  };
}

/** The White Flame at a time of the scene: where, which way it faces, how big, which motion at which clip time. */
function flameAt(run, t) {
  const st = stageOf(run), { o, h } = st, face = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
  const atFlick = face(st.white, st.flick), atTavi = face(st.white, h), i = beatAt(t), [from, clip, long] = BEATS[i];
  const next = BEATS[i + 1]?.[0] ?? SCENE.end, k = (t - from) / Math.max(.01, next - from), time = Math.min(long, (t - from) * (long / Math.max(.01, next - from)));
  // The bark is faceted. Keep the face just outside the lip on every approach.
  const inHollow = { x: o.x + o.fx * .2, y: o.y - .3, z: o.z + o.fz * .2 };
  // Turned to Flick, but open to the eye of the beat (a three-quarter face, never edge-on).
  const toward = eye => face(st.white, lerp3(st.flick, eye, .45));
  let p = st.white, yaw = atFlick, size = 1;
  if (clip === 'Peek') { p = inHollow; yaw = face(o, h); }
  else if (clip === 'StepOut') { p = lerp3(inHollow, st.white, ease(k)); yaw = face(p, lerp3(st.flick, st.twoEye, .45)); }
  else if (clip === 'LookOver') yaw = toward(st.lookEye);
  else if (clip === 'TurnBack') yaw = atFlick;                       // the motion itself turns it round
  else if (clip === 'Bow') { p = { ...st.white, y: st.white.y - .3 * ease(k / .3) }; yaw = atTavi; }
  else if (clip === 'IntoBlade') {
    // Along his arm, from the hand up to the blade, thinning as it goes.
    const low = { ...st.white, y: st.white.y - .3 };
    p = k < .45 ? lerp3(low, st.hand, ease(k / .45)) : lerp3(st.hand, st.tip, ease((k - .45) / .55));
    yaw = atTavi;
    size = 1 - .9 * ease(k);
  } else if (clip === 'Idle') size = 0;
  return { ...p, yaw, size, clip, time };
}

/** Flick out of his lantern for the scene: beside the White Flame, and home again as it goes into the blade. */
function flickAt(run, t) {
  if (t < .5 || t > SCENE.blade + .4) return null;
  const st = stageOf(run), k = ease((t - .5) / .4);
  const seat = { x: st.h.x + st.S.x * .3, y: st.h.y + .95, z: st.h.z + st.S.z * .3 };
  const back = t > SCENE.blade ? ease((t - SCENE.blade) / .4) : 0;
  const at = lerp3(lerp3(seat, st.flick, k), seat, back);
  const look = t < SCENE.bow ? st.white : t < SCENE.blade ? { x: st.h.x, y: st.h.y + 1.5, z: st.h.z } : st.tip;
  // Delighted to meet it, posing while looked over, snubbed, then watching it bow to Tavi.
  const clip = t < SCENE.look ? 'Laugh' : t < SCENE.turn ? 'Proud' : t < SCENE.bow + .8 ? 'Sad' : 'Idle';
  return { ...at, look, size: .3 * Math.max(.05, 1 - back * .9), clip };
}

/** The eye and lens of each beat: wide screens the shore meeting's 36 mm, tall ones 50 (more of the body in a narrow frame). */
const LENS = { wide: { hollow: 32, two: 30, look: 40, back: 40, bow: 44, lift: 46 }, tall: { hollow: 50, two: 46, look: 54, back: 54, bow: 65, lift: 70 } };

/**
 * The scene of the power, a held shot for each beat (cut, softened over a tenth of a second): the hollow, the two
 * flames, over Flick's shoulder, over the White Flame's back, up at Tavi past its bow, Tavi from the side lifting the
 * burning sword, held at the top. `blocked(x, y, z)`: the forest's eye rule (the side where nothing stands is chosen once).
 */
export function flameShot(run, rig, at, real, calm, blocked = () => false) {
  const s = run.part === 'forest' ? run.story : null;
  if (s?.flame !== 'scene') {
    if (rig.shot.forest === 'flame') { rig.shot.on = 0; rig.shot.free = false; rig.shot.forest = false; }
    if (s?.flame !== 'scene') sideOf = null;
    flameYaw = null;
    return false;
  }
  // The scene has the controls (the hero is held): the play's eye waits where it stood when the scene began, so when
  // it gives them back (at its end or skipped) the held key means what it meant, with no turn of the eye.
  flameYaw ??= rig.yaw;
  rig.settleTo?.(flameYaw);
  const t = sceneTime(s), st = stageOf(run, blocked), f = flameAt(run, Math.min(t, SCENE.blade - .01));
  const lens = LENS[rig.camera.aspect < 1 ? 'tall' : 'wide'], mid = (a, b, up = 0) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + up, z: (a.z + b.z) / 2 });
  let eye, look, mm;
  if (t < SCENE.out) { eye = st.hollowEye; look = { x: st.o.x, y: st.o.y - .2, z: st.o.z }; mm = lens.hollow; }
  else if (t < SCENE.look) { eye = st.twoEye; look = mid(st.flick, f, .10); mm = lens.two; }
  else if (t < SCENE.turn) { eye = st.lookEye; look = { x: st.white.x, y: st.white.y + .05, z: st.white.z }; mm = lens.look; }
  else if (t < SCENE.bow) { eye = st.backEye; look = { x: st.flick.x, y: st.flick.y + .05, z: st.flick.z }; mm = lens.back; }
  else if (t < SCENE.blade) { eye = st.bowEye; look = mid(st.white, { x: st.h.x, y: st.h.y + 1.45, z: st.h.z }); mm = lens.bow; }
  else {
    eye = st.liftEye;
    look = { x: st.h.x + st.D.x * .47, y: st.h.y + 1.4, z: st.h.z + st.D.z * .47 };
    // The blade points across the picture. Keep its horizontal clearance
    // when a narrow screen would otherwise cut off the tip.
    mm = Math.max(lens.lift, THREE.MathUtils.radToDeg(2 * Math.atan(.4 / rig.camera.aspect)));
  }
  rig.shot.at.set(eye.x, eye.y, eye.z);
  rig.shot.to.set(look.x, look.y, look.z);
  rig.shot.lens = mm;
  rig.shot.on = calm ? 1 : Math.min(1, t / .25, Math.max(0, (SCENE.end - t) / .2));
  rig.shot.free = true;
  rig.shot.forest = 'flame';
  return true;
}

/** Tavi in the scene: turned to the tree, watching; Flick out of his lantern; then he lifts the burning sword. */
export function flameHeroPose(run, at, mix) {
  const s = run.part === 'forest' ? run.story : null;
  if (s?.flame !== 'scene') return null;
  const t = sceneTime(s, mix), st = stageOf(run), yaw = Math.atan2(st.D.x, st.D.z), flick = flickAt(run, t);
  // Dress this picture directly. The forest scenery updates after the hero,
  // and the meadow can still own the shore while Tavi stands at the tree.
  // Bring his hand forward as the bow ends, then let the light grow up
  // the blade. Hold the same grip through the last beat.
  const lifting = t >= SCENE.blade - .25;
  const raise = ease((t - SCENE.blade + .25) / (SCENE.top - SCENE.blade + .25));
  return { yaw, weapon: 'sword', clip: lifting ? 'Cheer' : 'Idle',
    moment: lifting ? .16 * raise : (t / 2.4) % 1,
    look: { raise, blade: ease((t - SCENE.top + .1) / .4) }, ...flick ? { flick } : {} };
}

/**
 * The burning tree's hollow and its fire, and the White Flame of the power's scene (public/whiteflame.glb, isle-cast-2's):
 * Flick's kind of body in white-gold fire, narrow and proud, about 50 cm. The tree's trunk is the land's (isle-wood's).
 */
export function makeFlameScene(files, toon) {
  const group = new THREE.Group();
  group.name = 'forest-flame-scene';
  // uNear: near the eye its glow is halved and its face reads (the shore's meeting does the same for Flick).
  const fu = { uCool: { value: 0 }, uAura: { value: .3 }, uNear: { value: 1 }, uWhite: { value: 1 } };
  const hollow = new THREE.Group();
  // The hollow: a deep hole in the bark, drawn on its mouth with depth (a parallax): its far end burns, its walls are
  // lit by that fire from below and go dark toward the mouth; seen from the side, the far fire slides behind the rim.
  const eyeIn = new THREE.Vector3();
  const deep = new THREE.ShaderMaterial({
    uniforms: { uEye: { value: eyeIn }, uTime: shared.uTime },
    vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 uEye; uniform float uTime; varying vec2 vP;
void main() {
  vec2 q = vP / vec2(.39, .675);                                // the mouth's oval as a unit disc
  if (dot(q, q) > 1.) discard;
  vec3 v = normalize(uEye - vec3(vP, 0.));                      // to the eye, in the hollow's own frame (+z out of the bark)
  float depth = .75;                                            // metres to its far end
  vec2 far = (vP - v.xy / max(.2, v.z) * depth) / vec2(.3, .5);   // where this ray meets the far end, in its oval
  float atFar = dot(far, far);
  float flick = .85 + .15 * sin(uTime * 7.3) * sin(uTime * 3.1 + 1.);
  vec3 fire = mix(vec3(1., .78, .32), vec3(.85, .22, .03), smoothstep(.0, .9, atFar)) * (1.6 * flick);
  // A ray that misses the far end runs along the walls: lit from the fire below, dark toward the mouth.
  float wall = clamp(1. - (dot(q, q) - .25) / .75, 0., 1.);
  vec3 walls = vec3(.2, .05, .012) * wall * wall * (.5 + .5 * smoothstep(.2, -.8, q.y)) * flick;
  vec3 c = mix(walls, fire, smoothstep(1.05, .75, atFar));
  c *= smoothstep(1., .8, dot(q, q)) * .85 + .15;               // the rim's own shadow
  gl_FragColor = vec4(c, 1.);
}`
  });
  const dark = new THREE.Mesh(new THREE.CircleGeometry(.5, 32).scale(.78, 1.35, 1), deep);
  dark.name = 'forest-hollow';
  // The eye in the hollow's own frame, for its depth, as each picture draws it.
  dark.onBeforeRender = (_r, _s, camera) => { eyeIn.copy(camera.position); dark.worldToLocal(eyeIn); };
  const inner = new THREE.Group();
  const lick = new THREE.MeshBasicMaterial({ color: 0xff9a30, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false });
  // Tongues inside the hollow, licking up from its floor: the fire lives in the tree.
  const tongues = [[-.14, .42, .1], [.02, .55, .13], [.15, .38, .09]].map(([x, h, r]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7).translate(0, h / 2, 0), lick);
    // Deep in the hollow (behind its mouth, seen only through it as the far fire is).
    m.position.set(x * .6, -.5, .02);
    m.scale.setScalar(.6);
    return m;
  });
  hollow.add(dark, inner, ...tongues);
  group.add(hollow);
  // The crown of the tree burns too, quietly: low tongues, not a cone one looks up into.
  const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(.45, 1, 6).translate(0, .5, 0), lick, 9);
  crown.name = 'forest-fire-crown';
  const height = i => 1.4 + (i % 4) * .5;
  for (let i = 0; i < crown.count; i++) {
    const a = i / crown.count * Math.PI * 2, r = 1.2 + (i % 3) * .5;
    const m = new THREE.Matrix4().makeScale(1, height(i) * 1.15, 1);
    crown.setMatrixAt(i, m.setPosition(EMBER.x + Math.cos(a) * r, FLOOR + 7.2 + (i % 2) * .4, EMBER.z + Math.sin(a) * r));
  }
  // Bound every tip at full stretch before the first, possibly shorter frame.
  crown.computeBoundingBox();
  crown.boundingSphere = crown.boundingBox.getBoundingSphere(new THREE.Sphere());
  group.add(crown);
  // Over the crowns: a column of warm light and sparks rising from the burning tree, seen from the hall, the bank and
  // the decks above the roof of the wood (the driver's plan: every room's far end shows the next bright thing).
  const COLUMN = { from: FLOOR + 9, to: FLOOR + 64, r: 2.2 }, SPARKS = 40;
  const columnMat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv;
void main() {
  float up = vUv.y, side = 1. - abs(vUv.x * 2. - 1.);
  float ripple = .75 + .25 * sin(up * 14. - uTime * 2.3 + vUv.x * 9.);
  float a = smoothstep(0., .12, up) * pow(1. - up, 1.6) * side * side * ripple * .5;
  gl_FragColor = vec4(vec3(1., .66, .26) * a, a);
}`
  });
  const column = new THREE.Mesh(new THREE.CylinderGeometry(COLUMN.r * .6, COLUMN.r, COLUMN.to - COLUMN.from, 16, 1, true).translate(0, (COLUMN.to - COLUMN.from) / 2, 0), columnMat);
  column.position.set(EMBER.x, COLUMN.from, EMBER.z);
  column.frustumCulled = false;
  column.name = 'forest-fire-column';
  const sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.12, 0),
    new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }), SPARKS);
  sparks.frustumCulled = false;
  sparks.name = 'forest-fire-sparks';
  group.add(column, sparks);
  const sm = new THREE.Matrix4(), sq = new THREE.Quaternion(), sv = new THREE.Vector3(), ss = new THREE.Vector3();
  // The White Flame: its own file and motions, lit as Flick is lit (GLOW_FLAME with uWhite 1).
  const file = files.whiteflame ?? files.flick, model = cloneSkinned(file.scene), person = new THREE.Group(), spin = new THREE.Group();
  model.traverse(o => {
    if (!o.isMesh) return;
    o.material = o.material.name === 'Aura' ? auraMaterial(fu)
      : toon({ key: 'forest-white-flame', map: o.material.map, color: o.material.map ? 0xffffff : o.material.color, uniforms: fu, ash: false, ...GLOW_FLAME });
    o.castShadow = o.receiveShadow = false;
    o.frustumCulled = false;
  });
  model.rotation.y = -Math.PI / 2;                     // it looks down +X in its file
  spin.add(model);
  spin.scale.setScalar(file.scene.userData?.whiteflame?.tall ?? .5);
  person.add(spin);
  person.visible = false;
  group.add(person);
  const mixer = new THREE.AnimationMixer(model), clips = Object.fromEntries(file.animations.map(c => [c.name, c]));
  let action = null, clip = null;
  const play = name => {
    if (clip === name || !clips[name]) return;
    const next = mixer.clipAction(clips[name]);
    next.reset().play();
    next.clampWhenFinished = true;
    next.setLoop(name === 'Idle' ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action?.stop();
    action = next;
    clip = name;
  };
  return {
    group,
    update(run, s) {
      const o = hollowOf(run), now = performance.now() / 1000;
      hollow.position.set(o.x, o.y - .55, o.z);
      hollow.rotation.set(0, Math.atan2(o.fx, o.fz), 0);
      tongues.forEach((m, i) => m.scale.set(1, .8 + .35 * Math.abs(Math.sin(now * (5 + i) + i)), 1));
      for (let i = 0; i < crown.count; i++) {
        crown.getMatrixAt(i, sm);
        sm.elements[5] = height(i) * (.75 + .4 * Math.abs(Math.sin(now * (3 + i * .7) + i)));
        crown.setMatrixAt(i, sm);
      }
      crown.instanceMatrix.needsUpdate = true;
      // The column burns while the tree does: until the forest's fire is lit (then the whole wood is alight).
      const tall = !run.lit?.includes('forest');
      column.visible = sparks.visible = tall;
      if (tall) {
        for (let i = 0; i < SPARKS; i++) {
          const t = (now * (.06 + (i % 7) * .008) + i / SPARKS) % 1, a = i * 2.39 + now * .3;
          sv.set(EMBER.x + Math.cos(a) * (1 + t * 3) + Math.sin(now * .7 + i) * .6, COLUMN.from + t * (COLUMN.to - COLUMN.from), EMBER.z + Math.sin(a) * (1 + t * 3));
          sm.compose(sv, sq, ss.setScalar((1 - t) * (1.4 + (i % 3) * .5)));
          sparks.setMatrixAt(i, sm);
        }
        sparks.instanceMatrix.needsUpdate = true;
      }
      const scene = run.part === 'forest' && s.flame === 'scene';
      // Before the scene the flame sits unseen in the fire of the hollow; after it, it is in the blade.
      person.visible = scene;
      if (!scene) { clip = null; return; }
      const t = sceneTime(s), f = flameAt(run, t);
      person.visible = f.size > .01;
      person.position.set(f.x, f.y, f.z);
      person.rotation.set(0, f.yaw, 0);
      person.scale.setScalar(Math.max(.001, f.size));
      // The motion at the rules' time (a held moment shows the same pose whatever the frame rate).
      play(f.clip);
      if (action) { action.time = f.time; mixer.update(0); }
    }
  };
}

// ---------------------------------------------------------------- the rise

/** Seconds into Old Antler's waking (his Wake clip, 5 s), or null. */
function riseTime(run, s) {
  const a = s?.antler;
  return a?.mode === 'wake' ? (run.tick - a.since) / 60 : null;
}

/**
 * The rise: the eye low at the hero's feet looking up along the antlers, then up and out over the glade to the sea;
 * the ground shakes all through it. Control stays with the player (the rules lock nothing).
 */
let riseEye = null;
export function riseShot(run, rig, at, real, calm, blocked = () => false) {
  const s = run.part === 'forest' ? run.story : null, t = riseTime(run, s);
  if (t === null || t > 4.4) {
    if (rig.shot.forest === 'rise') { rig.shot.on = 0; rig.shot.free = false; rig.shot.forest = false; }
    return false;
  }
  const a = s.antler, b = s.board.pose, h = run.hero;
  // Postcard 05: on the ground, 20 m to his side, 1.5 m up, the sun behind him; he rises out of the lower edge of the
  // picture with the hero small on top. Of his two sides, the one away from the sun.
  const right = { x: -Math.sin(b.yaw), z: Math.cos(b.yaw) }, sun = HOURS[Math.min(5, run.lit?.length ?? 1)]?.sun ?? [1, 1, 0];
  // Away from the sun first, then the other side, at 20, 18 or 22 m: the first spot whose line to him no trunk cuts.
  if (!riseEye || riseEye.since !== a.since) {
    const away = right.x * sun[0] + right.z * sun[2] > 0 ? -1 : 1, seen = [];
    for (const side of [away, -away]) for (const far of [20, 18, 22]) seen.push({ side, far });
    const free = ({ side, far }) => {
      const ex = b.x + right.x * far * side, ez = b.z + right.z * far * side;
      for (let i = 0; i <= 10; i++) {
        const k = i / 10;
        if (blocked(ex + (b.x - ex) * k * .8, FLOOR + 1.5 + (b.y + 2 - FLOOR - 1.5) * k * .8, ez + (b.z - ez) * k * .8)) return false;
      }
      return true;
    };
    riseEye = { since: a.since, ...(seen.find(free) ?? seen[0]) };
  }
  const ground = new THREE.Vector3(b.x + right.x * riseEye.far * riseEye.side, FLOOR + 1.5, b.z + right.z * riseEye.far * riseEye.side);
  const behind = new THREE.Vector3(h.x - Math.cos(b.yaw) * 6, h.y + 3.5, h.z - Math.sin(b.yaw) * 6);
  const k = calm ? (t < 3 ? 0 : 1) : ease((t - 3) / 1);
  // He was carried up: the play's eye given back stands behind him on the way the board faces (where the shot ends),
  // and the scene holds the controls until its last picture (script.js RISE.hold).
  if (t >= 3) rig.settleTo?.(Math.atan2(Math.cos(b.yaw), Math.sin(b.yaw)));
  rig.shot.at.copy(ground).lerp(behind, k);
  const onHim = new THREE.Vector3(b.x, b.y + 2.5, b.z), sea = new THREE.Vector3(h.x + Math.cos(b.yaw) * 40, h.y - 2, h.z + Math.sin(b.yaw) * 40);
  rig.shot.to.copy(onHim).lerp(sea, k);
  rig.shot.lens = 46 - 8 * k;
  rig.shot.on = Math.min(1, t / .2, Math.max(0, (4.4 - t) / .4));
  rig.shot.free = true;
  rig.shot.forest = 'rise';
  if (!calm && t < 3.2) rig.shake?.(.08 + .1 * Math.sin(t * 2.3) ** 2);
  return true;
}

/**
 * What falls and flies while he rises: clods of earth and turf off his flanks, birds leaving the glade's trees. And
 * the fire on the pillars of his back once lit. Plain meshes, few draws.
 */
/**
 * Smoke off the glade's dry patches where his stamps struck sparks (script.js dryPatches): slow warm-grey puffs
 * rising from the patch, thinning as they go. Grey and warm: never the sickness's violet, never fire's gold.
 */
export function makeSmoke(toon) {
  const PUFFS = 7, all = GLADE_DRY.length * PUFFS, m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), k = new THREE.Vector3();
  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), toon({ key: 'forest-smoke', color: 0x9b958c, fade: true }), all);
  puffs.frustumCulled = false;
  puffs.name = 'forest-smoke';
  const fade = puffs.material.userData.uniforms.uFade;
  fade.value = .55;
  const group = new THREE.Group();
  group.add(puffs);
  return {
    group,
    update(run, s) {
      const smoke = run.part === 'forest' ? s.smoke ?? [] : [];
      let n = 0;
      GLADE_DRY.forEach((p, i) => {
        if (!smoke[i]) return;
        const age = (run.tick - smoke[i]) / 60, grow = Math.min(1, age / 1.5);
        for (let j = 0; j < PUFFS; j++) {
          const t = (age * .22 + j / PUFFS) % 1, a = j * 2.4 + i;
          v.set(p.x + Math.cos(a) * (1.5 + t * 1.2) + t * 1.5, FLOOR + .4 + t * 6, p.z + Math.sin(a) * (1.5 + t * 1.2));
          const size = (.6 + t * 1.4) * grow * (1 - t * t);
          m.compose(v, q, k.setScalar(Math.max(.01, size)));
          puffs.setMatrixAt(n++, m);
        }
      });
      puffs.count = n;
      puffs.visible = n > 0;
      if (n) puffs.instanceMatrix.needsUpdate = true;
    }
  };
}

export function makeRise(toon) {
  const group = new THREE.Group();
  group.name = 'forest-rise';
  const CLODS = 40, BIRDS = 14;
  const clods = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.35, 0), toon({ key: 'forest-clods', color: 0x4a3a26 }), CLODS);
  const birds = new THREE.InstancedMesh(new THREE.ConeGeometry(.18, .7, 3).rotateX(Math.PI / 2).scale(2.4, .3, 1), new THREE.MeshBasicMaterial({ color: 0x1a1612 }), BIRDS);
  clods.frustumCulled = birds.frustumCulled = false;
  clods.castShadow = true;
  group.add(clods, birds);
  const flame = new THREE.MeshBasicMaterial({ color: 0xffb648, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false });
  const fires = TORCHES.map(() => {
    const g = new THREE.Group();
    [[0, .9, .32], [.12, .62, .2], [-.12, .7, .22]].forEach(([x, h, r]) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7).translate(0, h / 2, 0), flame);
      m.position.x = x;
      g.add(m);
    });
    g.visible = false;
    group.add(g);
    return g;
  });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Vector3();
  const rand = i => { const x = Math.sin(i * 91.17 + 3.3) * 43758.5; return x - Math.floor(x); };
  return {
    group,
    update(run, s) {
      const a = s.antler, sm = sample(a.clip, Math.max(0, (run.tick - a.since) / 60)), pts = points(a, sm), now = performance.now() / 1000;
      TORCHES.forEach((k, i) => {
        const p = pts.torches[k];
        fires[i].visible = !!s.torches[i];
        fires[i].position.set(p.x, p.y - .15, p.z);
        fires[i].children.forEach((c, j) => c.scale.set(1, .8 + .3 * Math.abs(Math.sin(now * (6 + j) + i)), 1));
      });
      const t = riseTime(run, s);
      clods.visible = birds.visible = t !== null && t < 7;
      if (!clods.visible) return;
      const b = s.board.pose;
      for (let i = 0; i < CLODS; i++) {
        // Each clod leaves a point of his board's rim at its own moment and falls with gravity, tumbling.
        const born = rand(i) * 4, age = t - born, ang = rand(i + 7) * Math.PI * 2;
        const rx = Math.cos(ang) * 8.5, rz = Math.sin(ang) * 5;
        const c = Math.cos(b.yaw), sn = Math.sin(b.yaw), x0 = b.x + rx * c - rz * sn, z0 = b.z + rx * sn + rz * c;
        const y = b.y - .3 + 1.2 * age - 11.25 * age * age, out = 1 + age * 1.6;
        if (age < 0 || y < FLOOR - .5) { m.compose(zero, q, zero); clods.setMatrixAt(i, m); continue; }
        q.setFromAxisAngle(v.set(rand(i + 1), rand(i + 2), rand(i + 3)).normalize(), age * 6);
        m.compose(v.set(b.x + (x0 - b.x) * out, y, b.z + (z0 - b.z) * out), q, one.set(1, 1, 1).multiplyScalar(.6 + rand(i + 4)));
        clods.setMatrixAt(i, m);
      }
      clods.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < BIRDS; i++) {
        // Birds burst out of the trees at the glade's rim and fly up and away from him.
        const ang = rand(i + 30) * Math.PI * 2, age = Math.max(0, t - .4 - rand(i + 31) * 1.2);
        const r = 26 + age * 9, x = GLADE.x + Math.cos(ang) * r, z = GLADE.z + Math.sin(ang) * r, y = FLOOR + 18 + age * 6 + Math.sin(now * 14 + i) * .3;
        q.setFromAxisAngle(v.set(0, 1, 0), -ang + Math.PI / 2);
        m.compose(v.set(x, y, z), q, one.set(1, 1 + .5 * Math.sin(now * 18 + i), 1));
        birds.setMatrixAt(i, m);
      }
      birds.instanceMatrix.needsUpdate = true;
    }
  };
}

// ---------------------------------------------------------------- Old Antler and Pip from their files

/** Old Antler in the unlit forest keeps his own colours, the bark brown and the back green: only a dust of the ash on
 *  him (a quarter of it), so his wind-ups read against the grey land (he is alive under it). */
const DUST = `
if (uAsh.x > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.30, .55, .15))) * vec3(.82, .86, .98), .25);`;
// The moss curls up at the end of the board. Use the triangle's slope:
// the smooth shading normal blends this steep lip into the walkable top.
const MOSS_LIP = `
if (uSleep > .5) {
  vec3 face = normalize(cross(dFdx(vAt), dFdy(vAt)));
  if (gl_FrontFacing && face.y >= 0. && face.y < .45 && dot(face.xz, v.xz) > .5 && vAt.y > uBoardTop) {${BARK_WINDOW}}
}`;
function toonFor(o, toon, uniforms, key, see = false, alive = false) {
  const name = o.material.name, dust = alive ? DUST : '';
  // His moss keeps its own colour in the unlit forest (he is alive, not the land): the stain of ash round his wounds
  // while he is sick, and a warm green once he is healed.
  if (name === 'Turf') {
    const turf = toon({ key: `${key}-turf`, map: o.material.map, uniforms, see, ash: false,
      head: 'varying float vAshes; uniform float uSick;\n' + (alive ? 'uniform float uSleep; uniform float uBoardTop;\n' : ''),
      vertexHead: 'attribute float _ash;\n', vertex: 'vAshes = _ash;\n',
      albedo: `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .60, .63) * (.8 + .4 * diffuseColor.g), vAshes * .8 * uSick);
diffuseColor.rgb *= mix(vec3(1.06, 1.04, .9), vec3(.92, .95, 1.), uSick);` + dust + (alive ? MOSS_LIP : '') });
    if (alive) turf.userData.sightCut = true;
    return turf;
  }
  if (name === 'Props') {
    // The sleeping board can be crossed right through a torch post. Open only
    // the part of the post in front of Tavi, keeping the turf under his feet.
    const post = toon({ key: `${key}-props`, vertexColors: true, uniforms, see, ...ANTLER_PROPS, ...alive ? {
      ash: false, head: ANTLER_PROPS.head + 'uniform float uSleep;\n',
      albedo: ANTLER_PROPS.albedo + dust + `
if (uSleep > .5) {
  vec3 toHero = uSee.xyz - cameraPosition;
  vec3 ray = toHero / max(.01, length(toHero));
  vec3 local = vAt - cameraPosition;
  float along = dot(local, ray);
  float off = length(local - ray * along);
  float cut = (1. - smoothstep(.85, 1.1, off)) * (1. - smoothstep(.0, .25, along - length(toHero)));
  if (hash1(floor(gl_FragCoord.xy)) < cut) discard;
}`
    } : {} });
    if (alive) {
      post.userData.sightCut = true;
      post.userData.eyePass = true;
    }
    return post;
  }
  const body = toon({ key: `${key}-${o.name}`, map: o.material.map, color: o.material.map ? 0xffffff : o.material.color, uniforms, see,
    ...alive ? { ash: false, head: 'uniform float uSleep;\n', albedo: dust + `\nif (uSleep > .5) {${BARK_WINDOW}}` } : {} });
  if (alive) body.userData.sightCut = true;
  return body;
}

const LOOPS = new Set(['Sleep', 'Idle', 'Walk', 'Run', 'Rest', 'Tired', 'Kneel', 'Charge']);

/** Old Antler: his model at his root, playing the clip the rules play, at the rules' time (antler.js). */
export function makeAntler(gltf, toon) {
  const uniforms = { uSick: { value: 1 }, uBurnt: { value: new THREE.Vector3() }, uSleep: { value: 0 }, uBoardTop: { value: 0 } };
  const model = cloneSkinned(gltf.scene), spin = new THREE.Group(), group = new THREE.Group();
  model.traverse(o => {
    if (!o.isMesh) return;
    if (o.material.name === 'Turf') o.userData.boardSurface = BOARD_ID;
    // A great foe: seen through where he stands between the eye and the hero (src/camera.js `near`).
    o.material = toonFor(o, toon, uniforms, 'forest-antler', true, true);
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  });
  spin.add(model);
  spin.scale.setScalar(gltf.scene.userData?.antler?.tall ?? 16.343);
  group.add(spin);
  group.name = 'forest-antler';
  const mixer = new THREE.AnimationMixer(model), clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
  let action = null, playing = null;
  return {
    group,
    update(run, s) {
      const st = s.antler, root = st.root;
      uniforms.uSleep.value = st.mode === 'sleep' && run.part === 'forest' && s.flame !== 'scene' ? 1 : 0;
      // Keep the whole walkable surface, including its .23 m hump and .02 m pose tolerance.
      uniforms.uBoardTop.value = s.board.pose.y + .25;
      group.position.set(root.x, root.y, root.z);
      group.rotation.y = root.yaw;
      const clip = clips[st.clip] ?? clips.Idle;
      if (playing !== clip) {
        action?.stop();
        action = mixer.clipAction(clip);
        action.play();
        playing = clip;
      }
      const t = Math.max(0, (run.tick - st.since) / 60);
      action.time = LOOPS.has(clip.name) ? t % clip.duration : Math.min(t, clip.duration - 1e-4);
      mixer.update(0);
      const healed = ['healed', 'home', 'lying', 'rest'].includes(st.mode);
      uniforms.uSick.value = healed ? Math.max(0, uniforms.uSick.value - .01) : 1;
      uniforms.uBurnt.value.set(...ROOTS.map(r => s.roots[r] >= 3 || healed ? 1 : 0));
    }
  };
}

/** Pip at his stump: a grey statue before the forest's fire, then a child at play. */
export function makePip(gltf, toon) {
  const model = cloneSkinned(gltf.scene), spin = new THREE.Group(), group = new THREE.Group();
  model.traverse(o => { if (o.isMesh) { o.material = toonFor(o, toon, {}, 'forest-pip'); o.castShadow = true; o.frustumCulled = false; } });
  spin.add(model);
  spin.scale.setScalar(gltf.scene.userData?.pip?.tall ?? 1.05);
  group.add(spin);
  group.position.set(PIP.x + 2.1, land(PIP.x + 2.1, PIP.z) ?? FLOOR, PIP.z);
  group.rotation.y = Math.PI * .75;
  group.name = 'forest-pip';
  const mixer = new THREE.AnimationMixer(model), clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
  let action = null, playing = null;
  return {
    group,
    update(run) {
      const clip = run.lit?.includes('forest') ? clips.Idle : clips.Statue ?? clips.Idle;
      if (playing !== clip) { action?.stop(); action = mixer.clipAction(clip); action.play(); playing = clip; }
      action.time = (run.tick / 60) % clip.duration;
      mixer.update(0);
    }
  };
}
