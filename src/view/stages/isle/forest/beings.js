// The forest's beings in the picture (isle-forest's own file; the land and light are isle-wood's in index.js): Old
// Antler and Pip from their files, the scene of the power (its eye and Tavi's pose).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { EMBER, FLOOR, GLADE, PIP, land } from '../../../../levels/isle/forest/land.js';
import { ROOTS, TORCHES, points } from '../../../../levels/isle/forest/antler.js';
import { sample } from '../../../../levels/isle/forest/antlerPath.js';
import { GLOW_FLAME, auraMaterial } from '../../../flick.js';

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
export const SCENE = { sit: 1, out: 2.1, look: 2.6, turn: 3.4, blade: 4.2, gone: 5.2, end: 340 / 60 };
const sceneTime = (s, mix = 0) => (s.flameTick + mix) / 60;
/** Where the hollow of the burning tree faces: toward the hero in the scene, else east (the road comes from there). */
function hollowOf(run) {
  const h = run.hero, s = run.part === 'forest' ? run.story : null;
  const dx = s?.flame === 'scene' ? h.x - EMBER.x : 1, dz = s?.flame === 'scene' ? h.z - EMBER.z : 0, d = Math.hypot(dx, dz) || 1;
  return { fx: dx / d, fz: dz / d, x: EMBER.x + dx / d * .95, y: FLOOR + 1.7, z: EMBER.z + dz / d * .95 };
}
/** The flame's place and the way it faces at a time of the scene (the picture of the person of light). */
function flameAt(run, t) {
  const h = run.hero, o = hollowOf(run), side = { x: -h.fz, z: h.fx };
  const lantern = { x: h.x + side.x * .35 + h.fx * .25, y: h.y + 1.05, z: h.z + side.z * .35 + h.fz * .25 };
  const hover = { x: lantern.x + (o.x - lantern.x) * .45, y: lantern.y + .55, z: lantern.z + (o.z - lantern.z) * .45 };
  const blade = { x: h.x + h.fx * .3, y: h.y + 2.35, z: h.z + h.fz * .3 };
  const ease = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  const lerp = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
  const face = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
  let p, yaw;
  if (t < SCENE.sit) { p = { ...o, y: o.y - .25 + Math.sin(t * 4) * .04 }; yaw = face(o, h); }
  else if (t < SCENE.out) { p = lerp({ ...o, y: o.y - .25 }, hover, ease((t - SCENE.sit) / (SCENE.out - SCENE.sit))); yaw = face(p, lantern); }
  else if (t < SCENE.look) { p = hover; yaw = face(hover, lantern); }
  else if (t < SCENE.turn) {
    // It looks at Flick, says nothing, and turns its back on him, chin up.
    p = hover;
    yaw = face(hover, lantern) + Math.PI * ease((t - SCENE.look) / (SCENE.turn - SCENE.look));
  } else { p = lerp(hover, blade, ease((t - SCENE.turn) / (SCENE.blade - SCENE.turn))); yaw = face(hover, lantern) + Math.PI; }
  const size = t < SCENE.blade ? 1 : Math.max(0, 1 - (t - SCENE.blade) / .35);
  return { ...p, yaw, size, proud: t >= SCENE.look && t < SCENE.blade };
}

/**
 * The scene of the power, seen at the hero's height from the side: the tree's burning hollow in the middle, Tavi at
 * the edge in profile, the person of light between them; no shot up into the crown. `blocked(x, y, z)`: the forest's
 * eye rule, so the eye picks the side of the line where nothing stands.
 */
export function flameShot(run, rig, at, real, calm, blocked = () => false) {
  const s = run.part === 'forest' ? run.story : null;
  if (s?.flame !== 'scene') {
    if (rig.shot.forest === 'flame') { rig.shot.on = 0; rig.shot.free = false; rig.shot.forest = false; }
    return false;
  }
  const t = sceneTime(s), h = run.hero, o = hollowOf(run);
  const mid = { x: (h.x + o.x) / 2, z: (h.z + o.z) / 2 }, dx = o.x - h.x, dz = o.z - h.z, d = Math.hypot(dx, dz) || 1;
  const across = { x: -dz / d, z: dx / d }, y = h.y + 1.35;
  // Of the two sides of the line hero-hollow, the one where the eye stands free; once chosen, kept for the scene.
  if (rig.shot.forest !== 'flame') {
    const free = side => [3.2, 4.2, 5].every(k => !blocked(mid.x + across.x * k * side, y, mid.z + across.z * k * side));
    rig.shot.flameSide = free(1) ? 1 : free(-1) ? -1 : 1;
  }
  const side = rig.shot.flameSide, far = 4.6 - .9 * Math.min(1, Math.max(0, (t - SCENE.out) / 2));
  rig.shot.at.set(mid.x + across.x * far * side - dx / d * .6, y, mid.z + across.z * far * side - dz / d * .6);
  // The eye looks at the hollow first, then at the flame, then at the lifted blade.
  const f = flameAt(run, Math.min(t, SCENE.blade - .01));
  const look = t < SCENE.sit ? o : t < SCENE.turn ? f : { x: h.x + h.fx * .2, y: h.y + 1.9, z: h.z + h.fz * .2 };
  // The hollow stays near the middle of the frame: the look leans toward it whatever else it follows.
  rig.shot.to.set(o.x * .5 + look.x * .5, (look.y ?? y) * .5 + o.y * .5, o.z * .5 + look.z * .5);
  rig.shot.lens = 38;
  rig.shot.on = calm ? 1 : Math.min(1, t / .4, Math.max(0, (SCENE.end - t) / .4));
  rig.shot.free = true;
  rig.shot.forest = 'flame';
  return true;
}

/** Tavi in the scene of the power: he turns to the tree, watches, and lifts the sword as the flame goes into it. */
export function flameHeroPose(run, at, mix) {
  const s = run.part === 'forest' ? run.story : null;
  if (s?.flame !== 'scene') return null;
  const t = sceneTime(s, mix), h = run.hero, o = hollowOf(run), yaw = Math.atan2(o.x - h.x, o.z - h.z);
  return t < SCENE.turn + .2 ? { yaw, clip: 'Idle', moment: (t / 2.4) % 1 } : { yaw, clip: 'Cheer', moment: Math.min(.999, (t - SCENE.turn - .2) / 1.4) };
}

// A white-gold fire: Flick's own shader with his palette moved toward white (the flame of the sword is not him).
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
  const fu = { uCool: { value: 0 }, uAura: { value: .55 }, uNear: { value: 1 } };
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
  spin.scale.setScalar(.8);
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
      // Before the scene the person sits in the hollow, seen as a brighter heart of the fire; after it, gone.
      person.visible = s.flame !== 'taken';
      if (!person.visible) return;
      const t = scene ? sceneTime(s) : 0, f = flameAt(run, t);
      person.position.set(f.x, f.y, f.z);
      person.rotation.y = f.yaw;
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
export function riseShot(run, rig, at, real, calm) {
  const s = run.part === 'forest' ? run.story : null, t = riseTime(run, s);
  if (t === null || t > 5.2) {
    if (rig.shot.forest === 'rise') { rig.shot.on = 0; rig.shot.free = false; rig.shot.forest = false; }
    return false;
  }
  const a = s.antler, sm = sample(a.clip, Math.max(0, t)), h = run.hero, tips = points(a, sm).tips;
  const tip = { x: (tips.L.x + tips.R.x) / 2, y: (tips.L.y + tips.R.y) / 2, z: (tips.L.z + tips.R.z) / 2 };
  const ease = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  const k = calm ? (t < 2 ? 0 : 1) : ease((t - 1.6) / 2.6);
  // Low: a metre behind and beside his feet. Out: high over the glade's east rim, looking west to the sea past him.
  const low = new THREE.Vector3(h.x - h.fx * 1.4 + h.fz * .8, h.y + .35, h.z - h.fz * 1.4 - h.fx * .8);
  const out = new THREE.Vector3(GLADE.x + 30, FLOOR + 30, GLADE.z + 8);
  rig.shot.at.copy(low).lerp(out, k);
  const up = new THREE.Vector3(tip.x, tip.y, tip.z), sea = new THREE.Vector3(GLADE.x - 60, FLOOR + 4, GLADE.z - 6);
  rig.shot.to.copy(up).lerp(sea, k);
  rig.shot.lens = 30 + 10 * k;
  rig.shot.on = Math.min(1, t / .3, Math.max(0, (5.2 - t) / .4));
  rig.shot.free = true;
  rig.shot.forest = 'rise';
  if (!calm && t < 4.6) rig.shake?.(.06 + .1 * Math.sin(t * 2.3) ** 2);
  return true;
}

/**
 * What falls and flies while he rises: clods of earth and turf off his flanks, birds leaving the glade's trees. And
 * the fire on the pillars of his back once lit. Plain meshes, few draws.
 */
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

function toonFor(o, toon, uniforms, key) {
  const name = o.material.name;
  // His moss keeps its own colour in the unlit forest (he is alive, not the land): the stain of ash round his wounds
  // while he is sick, and a warm green once he is healed.
  if (name === 'Turf') return toon({ key: `${key}-turf`, map: o.material.map, uniforms, ash: false, head: 'varying float vAshes; uniform float uSick;\n',
    vertexHead: 'attribute float _ash;\n', vertex: 'vAshes = _ash;\n',
    albedo: `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .60, .63) * (.8 + .4 * diffuseColor.g), vAshes * .8 * uSick);
diffuseColor.rgb *= mix(vec3(1.06, 1.04, .9), vec3(.92, .95, 1.), uSick);` });
  if (name === 'Props') return toon({ key: `${key}-props`, vertexColors: true, uniforms, ...ANTLER_PROPS });
  return toon({ key: `${key}-${o.name}`, map: o.material.map, color: o.material.map ? 0xffffff : o.material.color, uniforms });
}

const LOOPS = new Set(['Sleep', 'Idle', 'Walk', 'Run', 'Rest', 'Tired', 'Kneel', 'Charge']);

/** Old Antler: his model at his root, playing the clip the rules play, at the rules' time (antler.js). */
export function makeAntler(gltf, toon) {
  const uniforms = { uSick: { value: 1 }, uBurnt: { value: new THREE.Vector3() } };
  const model = cloneSkinned(gltf.scene), spin = new THREE.Group(), group = new THREE.Group();
  model.traverse(o => {
    if (!o.isMesh) return;
    o.material = toonFor(o, toon, uniforms, 'forest-antler');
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
