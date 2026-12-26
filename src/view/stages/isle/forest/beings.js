// The forest's beings in the picture (isle-forest's own file; the land and light are isle-wood's in index.js): Old
// Antler and Pip from their files, the scene of the power (its eye and Tavi's pose).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { EMBER, FLOOR, GLADE, PIP, land } from '../../../../levels/isle/forest/land.js';
import { ROOTS, TORCHES, points } from '../../../../levels/isle/forest/antler.js';
import { sample } from '../../../../levels/isle/forest/antlerPath.js';
import { GLOW_FLAME, auraMaterial } from '../../../flick.js';
import { HOURS } from '../mood.js';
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

/** Seconds of the scene of the power: the flame sits in the hollow, comes out to Flick, turns its back on him, goes
 *  into the blade. The rules hold Tavi for script.js FLAME.ticks (340, under 6 s): `end` is the same. */
export const SCENE = { eyes: .8, out: 1.6, look: 2.4, turn: 2.8, rude: 3.85, bow: 4.5, blade: 5.2, top: 6, end: 408 / 60 };
const sceneTime = (s, mix = 0) => (s.flameTick + mix) / 60;
const ease = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
const lerp3 = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
/** Where the hollow of the burning tree faces: toward the hero in the scene, else east (the road comes from there). */
function hollowOf(run) {
  const h = run.hero, s = run.part === 'forest' ? run.story : null;
  const dx = s?.flame === 'scene' ? h.x - EMBER.x : 1, dz = s?.flame === 'scene' ? h.z - EMBER.z : 0, d = Math.hypot(dx, dz) || 1;
  return { fx: dx / d, fz: dz / d, x: EMBER.x + dx / d * .95, y: FLOOR + 1.7, z: EMBER.z + dz / d * .95 };
}

/**
 * The scene's stage, fixed by where Tavi stands: D toward the hollow, S the free side across it (chosen once by the
 * eye rule), the two flames at the height of his face to that side (Flick on the left as the eye sees them, the
 * other on the right), the three eyes: on the hollow, on the two flames, on Tavi lifting the sword.
 */
let sideOf = null;
function stageOf(run, blocked = sideOf?.blocked ?? (() => false)) {
  const h = run.hero, o = hollowOf(run), dx = o.x - h.x, dz = o.z - h.z, d = Math.hypot(dx, dz) || 1, D = { x: dx / d, z: dz / d };
  const y = h.y + 1.45;
  if (!sideOf || sideOf.story !== run.story) {
    const free = side => [1.5, 2.6, 3.4].every(k => !blocked(h.x + D.x * .9 - D.z * side * k, y, h.z + D.z * .9 + D.x * side * k));
    sideOf = { story: run.story, side: free(1) ? 1 : free(-1) ? -1 : 1, blocked };
  }
  const S = { x: -D.z * sideOf.side, z: D.x * sideOf.side };
  const M = { x: h.x + D.x * .85 + S.x * .9, y, z: h.z + D.z * .85 + S.z * .9 };
  // The eye of the two-shot looks along -S: its right is (S.z, -S.x).
  const R = { x: S.z, z: -S.x };
  return {
    h, o, D, S, M,
    flick: { x: M.x - R.x * .38, y: M.y, z: M.z - R.z * .38 },
    white: { x: M.x + R.x * .38, y: M.y - .1, z: M.z + R.z * .38 },
    hollowEye: { x: o.x - D.x * 2.2 + S.x * 1.1, y, z: o.z - D.z * 2.2 + S.z * 1.1 },
    twoEye: { x: M.x + S.x * 2.2, y: y + .05, z: M.z + S.z * 2.2 },
    liftEye: { x: h.x + S.x * 3.2 + D.x * .6, y: h.y + 1.2, z: h.z + S.z * 3.2 + D.z * .6 },
    hand: { x: h.x + D.x * .35 + S.x * .25, y: h.y + 1.1, z: h.z + D.z * .35 + S.z * .25 },
    tip: { x: h.x + D.x * .3, y: h.y + 2.6, z: h.z + D.z * .3 }
  };
}

/** The white flame at a time of the scene: where, which way it faces, how big, whether proud, how it bows. */
function flameAt(run, t) {
  const st = stageOf(run), { o, h } = st, face = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
  const atFlick = face(st.white, st.flick), atTavi = face(st.white, h);
  let p = st.white, yaw = atFlick, size = 1, bow = 0, proud = false;
  if (t < SCENE.eyes) { p = { x: o.x, y: o.y - .25, z: o.z }; yaw = face(o, h); size = ease(t / SCENE.eyes) * .8 + .2; }
  else if (t < SCENE.out) { p = lerp3({ x: o.x, y: o.y - .25, z: o.z }, st.white, ease((t - SCENE.eyes) / (SCENE.out - SCENE.eyes))); yaw = face(p, st.flick); }
  else if (t < SCENE.look) bow = -.12 * Math.sin((t - SCENE.out) / (SCENE.look - SCENE.out) * Math.PI * 2);   // up and down at him
  else if (t < SCENE.rude) { yaw = atFlick + Math.PI * ease((t - SCENE.look) / (SCENE.turn - SCENE.look)); proud = true; }   // its back to him
  else if (t < SCENE.bow) { yaw = atFlick + Math.PI + (atTavi - atFlick - Math.PI) * ease((t - SCENE.rude) / .3); bow = .35 * Math.sin(Math.min(1, (t - SCENE.rude - .25) / .35) * Math.PI); }
  else if (t < SCENE.blade) {
    // Along his arm, from the hand up to the blade.
    const k = (t - SCENE.bow) / (SCENE.blade - SCENE.bow);
    p = k < .5 ? lerp3(st.white, st.hand, ease(k * 2)) : lerp3(st.hand, st.tip, ease(k * 2 - 1));
    yaw = atTavi;
    size = 1 - .85 * ease(k);
  } else size = 0;
  return { ...p, yaw, size, bow, proud };
}

/** Flick out of his lantern for the scene: from his seat to the left of the two flames, and home again at the blade. */
function flickAt(run, t) {
  if (t < SCENE.eyes + .1 || t > SCENE.blade + .2) return null;
  const st = stageOf(run), k = ease((t - SCENE.eyes - .1) / .35);
  const seat = { x: st.h.x + st.S.x * .3, y: st.h.y + .95, z: st.h.z + st.S.z * .3 };
  const back = t > SCENE.blade - .25 ? ease((t - SCENE.blade + .25) / .45) : 0;
  const at = lerp3(lerp3(seat, st.flick, k), seat, back);
  const look = t < SCENE.rude ? st.white : t < SCENE.bow ? { x: st.white.x, y: st.white.y + .1, z: st.white.z } : st.tip;
  const clip = t < SCENE.look ? 'Laugh' : t < SCENE.rude + .6 ? 'Sad' : 'Idle';
  return { ...at, look, size: .3 * Math.max(.05, 1 - back * .9), clip };
}

/**
 * The scene of the power: the eye on the hollow at the height of his face; then on the two flames from 2.2 m, Tavi
 * behind them; then on Tavi from the side lifting the burning sword, held at the top. `blocked(x, y, z)`: the forest's
 * eye rule (the side of the line where nothing stands is chosen once).
 */
export function flameShot(run, rig, at, real, calm, blocked = () => false) {
  const s = run.part === 'forest' ? run.story : null;
  if (s?.flame !== 'scene') {
    if (rig.shot.forest === 'flame') { rig.shot.on = 0; rig.shot.free = false; rig.shot.forest = false; }
    if (s?.flame !== 'scene') sideOf = null;
    return false;
  }
  const t = sceneTime(s), st = stageOf(run, blocked), f = flameAt(run, Math.min(t, SCENE.blade - .01));
  let eye, look;
  if (t < SCENE.out) { eye = st.hollowEye; look = t < SCENE.eyes ? st.o : f; }
  else if (t < SCENE.blade - .3) { eye = st.twoEye; look = { x: st.M.x, y: st.M.y - .05, z: st.M.z }; }
  else { eye = st.liftEye; look = { x: st.h.x + st.D.x * .2, y: st.h.y + 1.95, z: st.h.z + st.D.z * .2 }; }
  // A cut between the three eyes, softened over a tenth of a second (a held shot each).
  rig.shot.at.set(eye.x, eye.y, eye.z);
  rig.shot.to.set(look.x, look.y, look.z);
  // Long lenses: the two flames large at the height of his face, Tavi behind them; the lift close on him.
  rig.shot.lens = t < SCENE.out ? 34 : t < SCENE.blade - .3 ? 22 : 28;
  rig.shot.on = calm ? 1 : Math.min(1, t / .25, Math.max(0, (SCENE.end - t) / .35));
  rig.shot.free = true;
  rig.shot.forest = 'flame';
  return true;
}

/** Tavi in the scene: turned to the tree, watching; Flick out of his lantern; then he lifts the burning sword. */
export function flameHeroPose(run, at, mix) {
  const s = run.part === 'forest' ? run.story : null;
  if (s?.flame !== 'scene') return null;
  const t = sceneTime(s, mix), st = stageOf(run), yaw = Math.atan2(st.D.x, st.D.z), flick = flickAt(run, t);
  const lift = t >= SCENE.blade - .1;
  return { yaw, weapon: 'sword', clip: lift ? 'Cheer' : 'Idle', moment: lift ? Math.min(.62, (t - SCENE.blade + .1) / 1.4) : (t / 2.4) % 1, ...flick ? { flick } : {} };
}

const WHITE_FLAME = { ...GLOW_FLAME, after: GLOW_FLAME.after
  .replace('vec3 deep = vec3(1., .32, .04), gold = vec3(1., .72, .22), core = vec3(1., .96, .78);',
    'vec3 deep = vec3(.95, .55, .16), gold = vec3(1., .82, .5), core = vec3(1., .97, .88);') };

/**
 * The burning tree's hollow and its fire, and the person of light of the power's scene: Flick's body (public/flick.glb)
 * in a white-gold fire, about 60 cm, small and proud and silent. The tree's trunk is the land's (isle-wood's file).
 */
export function makeFlameScene(files, toon) {
  const group = new THREE.Group();
  group.name = 'forest-flame-scene';
  // The hollow: a dark oval in the trunk's side with the fire inside it and tongues licking out of its rim.
  const fu = { uCool: { value: 0 }, uAura: { value: .3 }, uNear: { value: 1 } };
  const hollow = new THREE.Group();
  const glowAt = (r, color, z, op) => new THREE.Mesh(new THREE.CircleGeometry(r, 24).scale(.78, 1.3, 1).translate(0, -.05, z),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  const dark = new THREE.Mesh(new THREE.CircleGeometry(.5, 24).scale(.78, 1.35, 1), new THREE.MeshBasicMaterial({ color: 0x0c0503 }));
  const inner = new THREE.Group();
  inner.add(glowAt(.42, 0x8a2a06, .01, .9), glowAt(.3, 0xd06010, .02, .9), glowAt(.18, 0xffc050, .03, .9));
  const lick = new THREE.MeshBasicMaterial({ color: 0xff9a30, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false });
  // Tongues inside the hollow, licking up from its floor: the fire lives in the tree.
  const tongues = [[-.14, .42, .1], [.02, .55, .13], [.15, .38, .09]].map(([x, h, r]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7).translate(0, h / 2, 0), lick);
    m.position.set(x, -.55, .04);
    return m;
  });
  hollow.add(dark, inner, ...tongues);
  group.add(hollow);
  // The crown of the tree burns too, quietly: low tongues, not a cone one looks up into.
  const crown = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, r = 1.2 + (i % 3) * .5, h = 1.4 + (i % 4) * .5;
    const m = new THREE.Mesh(new THREE.ConeGeometry(.45, h, 6).translate(0, h / 2, 0), lick);
    m.position.set(EMBER.x + Math.cos(a) * r, FLOOR + 7.2 + (i % 2) * .4, EMBER.z + Math.sin(a) * r);
    crown.add(m);
  }
  group.add(crown);
  // The person of light.
  const model = cloneSkinned(files.flick.scene), person = new THREE.Group(), spin = new THREE.Group();
  model.traverse(o => {
    if (!o.isMesh) return;
    o.material = o.material.name === 'Aura' ? auraMaterial(fu)
      : toon({ key: 'forest-flame-person', map: o.material.map, color: o.material.map ? 0xffffff : o.material.color, uniforms: fu, ash: false, ...WHITE_FLAME });
    o.castShadow = o.receiveShadow = false;
    o.frustumCulled = false;
  });
  model.rotation.y = -Math.PI / 2;                     // he looks down +X in his file
  spin.add(model);
  // Narrow and upright, chin up: the other one is round.
  spin.scale.set(.32, .5, .32);
  person.add(spin);
  person.visible = false;
  group.add(person);
  const mixer = new THREE.AnimationMixer(model), clips = Object.fromEntries(files.flick.animations.map(c => [c.name, c]));
  let action = null, clip = null;
  const play = name => {
    if (clip === name || !clips[name]) return;
    const next = mixer.clipAction(clips[name]);
    next.reset().play();
    if (action) next.crossFadeFrom(action, .3, false);
    action = next;
    clip = name;
  };
  play('Idle');
  let last = null;
  return {
    group,
    update(run, s) {
      const o = hollowOf(run);
      hollow.position.set(o.x, o.y - .55, o.z);
      hollow.rotation.set(0, Math.atan2(o.fx, o.fz), 0);
      const now = performance.now() / 1000, dt = last === null ? 0 : Math.min(.1, now - last);
      last = now;
      tongues.forEach((m, i) => m.scale.set(1, .8 + .35 * Math.abs(Math.sin(now * (5 + i) + i)), 1));
      crown.children.forEach((m, i) => m.scale.set(1, .75 + .4 * Math.abs(Math.sin(now * (3 + i * .7) + i)), 1));
      const scene = run.part === 'forest' && s.flame === 'scene';
      // Before the scene the flame sits unseen in the fire of the hollow; after it, it is in the blade.
      person.visible = scene;
      if (!scene) return;
      const t = sceneTime(s), f = flameAt(run, t);
      person.visible = f.size > .01;
      person.position.set(f.x, f.y, f.z);
      person.rotation.set(f.bow, f.yaw, 0, 'YXZ');
      person.scale.setScalar(Math.max(.001, f.size));
      play(f.proud ? 'Proud' : 'Idle');
      mixer.update(dt);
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

function toonFor(o, toon, uniforms, key, see = false) {
  const name = o.material.name;
  // His moss keeps its own colour in the unlit forest (he is alive, not the land): the stain of ash round his wounds
  // while he is sick, and a warm green once he is healed.
  if (name === 'Turf') return toon({ key: `${key}-turf`, map: o.material.map, uniforms, see, ash: false, head: 'varying float vAshes; uniform float uSick;\n',
    vertexHead: 'attribute float _ash;\n', vertex: 'vAshes = _ash;\n',
    albedo: `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .60, .63) * (.8 + .4 * diffuseColor.g), vAshes * .8 * uSick);
diffuseColor.rgb *= mix(vec3(1.06, 1.04, .9), vec3(.92, .95, 1.), uSick);` });
  if (name === 'Props') return toon({ key: `${key}-props`, vertexColors: true, uniforms, see, ...ANTLER_PROPS });
  return toon({ key: `${key}-${o.name}`, map: o.material.map, color: o.material.map ? 0xffffff : o.material.color, uniforms, see });
}

const LOOPS = new Set(['Sleep', 'Idle', 'Walk', 'Run', 'Rest', 'Tired', 'Kneel', 'Charge']);

/** Old Antler: his model at his root, playing the clip the rules play, at the rules' time (antler.js). */
export function makeAntler(gltf, toon) {
  const uniforms = { uSick: { value: 1 }, uBurnt: { value: new THREE.Vector3() } };
  const model = cloneSkinned(gltf.scene), spin = new THREE.Group(), group = new THREE.Group();
  model.traverse(o => {
    if (!o.isMesh) return;
    // A great foe: seen through where he stands between the eye and the hero (src/camera.js `near`).
    o.material = toonFor(o, toon, uniforms, 'forest-antler', true);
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
