// The meadow's foes and its guardian drawn with isle-cast's models (public/blot.glb, slasher.glb, tusker.glb,
// watcher.glb): each a skinned copy in the toon light, posed every frame from its state in the rules, so the picture
// always shows what the rules do. A blow's clip is timed so its contact (the model's own `hit` share, from the file's
// `userData.<model>.blows`) lands on the tick the rules strike. The glows are those of src/lab/cast.js.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { toon } from './light.js';
import { makeDebris } from './toys.js';
import { BARK_WINDOW, GLOW_DARK, pieceDepth } from './glows.js';

// The Watcher's glow and his broken pieces: src/view/glows.js (the lab's cast page draws him with the same).
const GLOW_VIOLET = { albedo: `
float violet = smoothstep(.1, .22, diffuseColor.b - diffuseColor.g) * smoothstep(.0, .06, diffuseColor.r - diffuseColor.g);
glow += violet * vec3(.8, .35, 1.6) * 1.3;
` };
// The cave's ringer: its pale stone bell made old bronze-slate, so that its clapper is the light (violet glow after).
const GLOW_RINGER = { albedo: `
float pale = smoothstep(.5, .68, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.26, .23, .2), pale * .82);
` + GLOW_VIOLET.albedo };
const BURN = 'uniform float uBurn; uniform float uGone;\n';
const BURN_ALBEDO = 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.08, .05, .04), uBurn * .6); glow += vec3(1.6, .6, .15) * uBurn * .25 * (.5 + .5 * sin(uTime * 9. + vAt.y * 4.));';

/**
 * How each model is drawn: its file, height, glow, the clip it walks and rests in, and which clip each move of the
 * rules plays. `fast` is its run.
 */
export const FOES = {
  blot: { file: 'blot', tall: .8, walk: 'Hop', rest: 'Idle', moves: { bite: 'Bite', slam: 'Slam' } },
  slasher: { file: 'slasher', tall: 1.9, walk: 'Walk', rest: 'Idle', moves: { slash: 'Slash', bash: 'Bash' } },
  orrin: { file: 'orrin', tall: 1.8, walk: 'Idle', rest: 'Idle', moves: { teach: 'Teach' }, moods: { welcome: 'Welcome', laugh: 'Laugh' } },
  tusk: { file: 'tusker', tall: 1.6, glow: GLOW_VIOLET, walk: 'Walk', fast: 'Run', rest: 'Idle', moves: { gore: 'Gore', charge: 'Charge' } },
  // The forest's (isle-forest, models by isle-cast-2): the thornling rolls and bursts its needles; the pretender (the
  // mimic's file) stands as a tree, walks, strikes crosswise and sweeps its roots.
  thornling: { file: 'thornling', tall: .7, walk: 'Walk', rest: 'Idle', moves: { roll: 'Roll', needles: 'Burst' } },
  pretender: { file: 'mimic', tall: 6.4, walk: 'Walk', rest: 'Tree', moves: { cross: 'Cross', roots: 'Sweep' } },
  // rests: where his dome comes to lie after it falls, the nearest of four (world x, z): in the ring of the court's wall
  // on its diagonals (14.3 m from the middle, past the 13 m one walks on; clear of the breach and both gates).
  // The cave's blind (isle-cave; models by isle-cast-2): the bell-headed bat flies its idle, the digger walks on its claws.
  // In the cave's dark they keep their own dark colours (no ash): only the bell's clapper, the eyes and cracks glow.
  ringer: { file: 'ringer', tall: .9, glow: GLOW_RINGER, ash: false, colors: true, walk: 'Fly', rest: 'Idle', moves: { dive: 'Dive', cry: 'Cry' } },
  digger: { file: 'digger', tall: 1.4, glow: GLOW_VIOLET, ash: false, colors: true, walk: 'Walk', rest: 'Idle', moves: { swipe: 'Swipe', slam: 'Slam', rise: 'Rise' } },
  // The shore's (isle-shore; models by isle-cast-2): the crab behind its half a ship's side, the Drowned with its lantern.
  crab: { file: 'crab', tall: 1.3, walk: 'Walk', rest: 'Guard', moves: { shove: 'Bash', snap: 'Snip' } },
  drowned: { file: 'drowned', tall: 2.1, walk: 'Lure', rest: 'Idle', moves: { hook: 'Pull', chop: 'Swing' } },
  watcher: { file: 'watcher', tall: 5.4, glow: GLOW_DARK, walk: 'Walk', rest: 'Idle', guardian: true,
    rests: [[10.1, -33.1], [-10.1, -33.1], [10.1, -12.9], [-10.1, -12.9]], moves: {
    fist: 'Fist', sweep: 'Sweep', stones: 'Stones', club: 'ClubLeft', smash: 'ClubRight', charge: 'Charge', quake: 'Sweep'
  } }
};

const WAY = 2.6;                                          // how near his healed walk a big stone may lie
const ROLL = 4;                                           // m/s: how fast his dome rolls to its place at the wall
const UP = new THREE.Vector3(0, 1, 0), axis = new THREE.Vector3(), turn = new THREE.Quaternion(), spinTo = new THREE.Quaternion();

/** The cut planes of a body with pieces (tools/watcher.py `cuts`, in his rest pose), as glows.js PIECE_CUT reads them. */
export function cutUniforms(pieces) {
  const cuts = [1, 2, 3, 4].map(k => new THREE.Vector4(...(pieces?.cuts?.[k] ?? [0, 0, 0, 1e9])));
  return { uCut: { value: cuts }, uWave: { value: pieces?.wave ?? 0 } };
}

/** One foe's picture: `{ group, materials, uniforms, update(e, dt, t, run), reset }` as view/foes.js wants it. */
export function makeModelFoe(name, gltf) {
  const info = FOES[name], uniforms = { uBurn: { value: 0 }, uGone: { value: 0 }, uSick: { value: 1 }, uFight: { value: 0 }, uBroken: { value: new THREE.Vector4() }, uWound: { value: 0 }, uBlaze: { value: 0 }, uHit: { value: 0 }, uHitAt: { value: new THREE.Vector3() }, ...cutUniforms(gltf.scene.userData?.[FOES[name].file]?.pieces) };
  const model = clone(gltf.scene), group = new THREE.Group(), spin = new THREE.Group(), materials = [];
  const mimic = name === 'pretender';
  if (mimic) uniforms.uMimic = { value: 0 };
  model.traverse(o => {
    if (!o.isMesh) return;
    const glow = info.glow ?? {};
    // A body of plain vertex colours (the thornling's `Props`) keeps them.
    const painted = o.material.name === 'Props' && !!o.geometry.attributes.color;
    o.material = toon({ key: `foe-${name}-${o.material.name}`, map: o.material.map, color: o.material.map ? 0xffffff : o.material.color,
      fade: true, uniforms, vertexColors: painted, ...(info.ash === false ? { ash: false } : {}), vertexHead: glow.vertexHead ?? '', vertex: glow.vertex ?? '',
      head: BURN + (glow.head ?? '') + (mimic ? 'uniform vec4 uSee; uniform float uMimic;\n' : ''),
      albedo: (painted ? 'diffuseColor.rgb = vStone.rgb;\n' : '') + (glow.albedo ?? '') + BURN_ALBEDO +
        (mimic ? `\nif (uMimic > .5) {${BARK_WINDOW}}` : '') });
    if (mimic) o.material.userData.sightCut = true;
    materials.push(o.material);
    if (o.geometry.attributes._piece) o.customDepthMaterial = pieceDepth(THREE, uniforms);
    o.castShadow = o.receiveShadow = true;
    // A skinned body is culled by a generous sphere round its rest shape (its widest blow, the sweep, stays inside):
    // never drawing it from far off, in the shadow pass too, saves a phone its triangles.
    if (o.isSkinnedMesh) {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      o.boundingSphere = o.geometry.boundingSphere.clone();
      o.boundingSphere.radius = o.boundingSphere.radius * 1.6 + .5;
    }
  });
  const props = [];
  model.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) props.push(o); });
  // Props are hidden but for the ones a model always holds (Orrin's sword: the lesson's blade must be seen).
  for (const o of props) o.visible = o.name === 'OrrinSword';
  const column = props.find(o => o.name === 'WatcherColumn');
  model.rotation.y = -Math.PI / 2;                       // the model looks down +X, the game down +Z
  // A guardian in his fight throws a faint violet light on the floor round him.
  const pool = info.guardian ? new THREE.Mesh(new THREE.CircleGeometry(info.tall * .75, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform float uFight, uSick; void main() { float d = length(vP) / ${(5.4 * .75).toFixed(2)}; gl_FragColor = vec4(vec3(.32, .12, .62) * (1. - smoothstep(.2, 1., d)) * uFight * uSick * .25, 1.); }`
  })) : null;
  if (pool) { pool.position.y = .06; pool.renderOrder = 2; group.add(pool); }
  spin.add(model);
  spin.scale.setScalar(info.tall);
  group.add(spin);
  const mixer = new THREE.AnimationMixer(model), clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
  const blows = gltf.scene.userData?.[info.file]?.blows ?? {};
  const actions = new Map();
  let playing = null;
  /** Shows `clip` at `share` of its length, at once: the rules give the moment. */
  const pose = (clip, share) => {
    const c = clips[clip] ?? clips[info.rest];
    if (!c) return;
    let action = actions.get(c.name);
    if (!action) { action = mixer.clipAction(c); actions.set(c.name, action); }
    if (playing !== action) { playing?.stop(); action.play(); playing = action; }
    action.time = Math.max(0, Math.min(.9999, share)) * c.duration;
    mixer.update(0);
  };
  let walk = 0, moodT = 0, moodFrom = null, brace = 0, braceSeen = undefined, look = 0;
  const head = info.guardian ? model.getObjectByName('mixamorigHead') : null, posedHead = new THREE.Quaternion();
  let looked = null, lastHero = null, still = 0, nodT = 0, nodded = false;
  const bite = name === 'blot' ? makeBite(model) : null;
  const pieces = gltf.scene.userData?.[info.file]?.pieces ? makePieces(model, gltf.scene.userData[info.file].pieces, uniforms, info.tall, info.rests) : null;
  /** A clip held under the one that plays, at `weight` (the hurt stance after his second border). */
  let under = null;
  const hold = (clip, share, weight) => {
    const c = clips[clip];
    let action = c && actions.get(c.name);
    if (c && !action) { action = mixer.clipAction(c); actions.set(c.name, action); }
    // Never under itself, and never stop the clip that plays on top (it may be the same one, e.g. Tired when open).
    if (!c || weight <= 0 || action === playing) {
      if (under && under !== playing) under.stop();
      under = null;
      return;
    }
    if (under !== action) { if (under && under !== playing) under.stop(); under = action; action.play(); }
    action.time = share * c.duration;
    action.weight = weight;
    playing.weight = 1 - weight;
    mixer.update(0);
  };
  // A blow on a body with pieces lights him only round where it lands (glows.js uHit), at a third of the white
  // view/foes.js gives smaller foes; the world's stop holds it, so it must stay small.
  const flash = pieces ? (e, run, real) => {
    const on = e.flash < 4;
    if (on && run?.hero) {
      const h = run.hero, d = Math.hypot(e.x - h.x, e.z - h.z) || 1, reach = Math.min(d, 1.6);
      uniforms.uHitAt.value.set(h.x + (e.x - h.x) / d * reach, (h.y ?? e.y ?? 0) + 1.6, h.z + (e.z - h.z) / d * reach);
    }
    uniforms.uHit.value = on ? Math.min(.35, uniforms.uHit.value + real * 20) : Math.max(0, uniforms.uHit.value - real * 4);
  } : null;
  return {
    group, materials, uniforms, flash,
    reset() {
      walk = 0; uniforms.uSick.value = 1; uniforms.uHit.value = 0; pieces?.reset();
      // His head as the pose gives it: no turn or nod carried over.
      if (head && looked) head.quaternion.copy(posedHead);
      look = 0; still = 0; nodT = 0; nodded = false; looked = null; lastHero = null;
    },
    update(e, dt, t, run) {
      if (mimic) uniforms.uMimic.value = run?.part === 'forest' && run.story.flame !== 'scene' && run.story.antler?.mode !== 'wake' ? 1 : 0;
      if (playing) playing.weight = 1;
      this.posed(e, dt, t);
      bite?.(e, t);
      if (pieces) {
        pieces.update(e, dt, group, t);
        // After his second border he holds himself as one hurt: a share of his tired stance under his walk and rest.
        const plain = !['tell', 'strike', 'recover', 'open', 'flinch', 'dizzy', 'stun', 'shift', 'awake', 'sleep', 'fall', 'dead'].includes(e.state);
        hold('Tired', .55, plain && (e.part ?? 0) >= 2 ? .35 : 0);
        // Healed and sitting by his gate, he turns his head after Tavi as he passes, a beat late (up to 46 degrees
        // each way); when Tavi stops near him he nods once, slowly.
        const hero = run?.hero, seated = e.state === 'awake' && e.deed === 'done';
        let want = 0;
        const near = seated && hero ? Math.hypot(hero.x - e.x, hero.z - e.z) : 99;
        if (near < 16) {
          const to = Math.atan2(hero.x - e.x, hero.z - e.z) - Math.atan2(e.fx, e.fz);
          want = Math.max(-.8, Math.min(.8, Math.atan2(Math.sin(to), Math.cos(to))));
        }
        look += (want - look) * (1 - Math.exp(-1.4 * dt));
        const moved = hero && lastHero ? Math.hypot(hero.x - lastHero.x, hero.z - lastHero.z) : 1;
        if (hero) lastHero = { x: hero.x, z: hero.z };
        if (near < 7 && moved < .01 && dt > 0) still += dt; else if (moved > .03) { still = 0; nodded = false; nodT = 0; }
        if (still > .5 && !nodded) nodT += dt;
        if (nodT > 1.6) { nodT = 0; nodded = true; }
        const nod = nodT > 0 ? Math.sin(Math.min(1, nodT / 1.6) * Math.PI) * .24 : 0;
        // The mixer does not write a bone again while its sample stays the same (a still frame): start from the pose,
        // never from last frame's turned head.
        if (head && looked && head.quaternion.equals(looked)) head.quaternion.copy(posedHead);
        if (head) posedHead.copy(head.quaternion);
        if (head && (Math.abs(look) > .001 || nod)) {
          // About the world's up, in the head's parent's frame (a bone's parents turn); the nod about the level line
          // across the way he looks.
          const into = head.parent.getWorldQuaternion(turn).invert();
          head.quaternion.premultiply(spinTo.setFromAxisAngle(axis.copy(UP).applyQuaternion(into), look));
          if (nod) {
            const a = Math.atan2(e.fx, e.fz) + look;
            head.quaternion.premultiply(spinTo.setFromAxisAngle(axis.set(Math.cos(a), 0, -Math.sin(a)).applyQuaternion(into), nod));
          }
          head.updateMatrixWorld(true);
        }
        if (head) (looked ??= new THREE.Quaternion()).copy(head.quaternion);
      }
    },
    posed(e, dt, t) {
      // Gone as the rules' dead fade says (view/foes.js sets uGone): through the toon's own dust.
      for (const m of materials) if (m.userData.uniforms.uFade) m.userData.uniforms.uFade.value = 1 - uniforms.uGone.value;
      const ticks = Math.max(1, e.stateTicks ?? 1), k = Math.min(1, t / ticks);
      const clip = info.moves[e.move], meta = blows[clip] ?? { hit: .55, end: .85 };
      if (column) column.visible = !!e.club;
      uniforms.uSick.value = e.settled ? 0 : e.state === 'awake' ? Math.max(0, uniforms.uSick.value - dt * .5) : 1;
      // Braced against blows on his guard (guardian.js BRACE): his seams flare for a moment, the warning before the shove.
      if (e.braceAt !== undefined && e.braceAt !== braceSeen) { braceSeen = e.braceAt; brace = .75; }
      brace = Math.max(0, brace - dt);
      uniforms.uFight.value = e.state === 'sleep' || e.state === 'awake' ? Math.max(0, uniforms.uFight.value - dt) : Math.min(1, uniforms.uFight.value + dt * .8) + brace * 2.5;
      // Orrin's laugh after the lesson stands over any wind-up he still begins.
      if (e.mood === 'laugh' && info.moods?.laugh && clips[info.moods.laugh]) {
        moodT = e.moodAt === moodFrom ? moodT + dt : 0; moodFrom = e.moodAt;
        return pose(info.moods.laugh, Math.min(.999, moodT / clips[info.moods.laugh].duration));
      }
      switch (e.state) {
        case 'tell': {
          // Wind-up to contact on the strike's tick: the guardian's first hit, or the plain foe's mark.
          const hitAt = e.guardian ? ticks * .72 : ticks;
          return pose(clip, t < hitAt ? meta.hit * t / hitAt : meta.hit + (meta.end - meta.hit) * Math.min(1, (t - hitAt) / Math.max(1, ticks - hitAt)));
        }
        case 'strike': return pose(clip, meta.hit + (meta.end - meta.hit) * k);
        case 'recover': case 'open': return pose(info.guardian ? 'Tired' : clip ?? info.rest, info.guardian ? k : meta.end + (1 - meta.end) * k);
        // Orrin met by a counter throws his arms wide (his Welcome), as one caught and pleased.
        case 'flinch': case 'dizzy': return pose(info.guardian ? 'Knee' : name === 'orrin' ? 'Welcome' : 'Hurt', name === 'orrin' ? .35 + k * .3 : k);
        case 'stun': return pose('Kneel', Math.min(1, k * 2));
        case 'shift': return pose(e.part === 0 && e.club === undefined ? 'TearColumn' : 'Knee', k);
        case 'awake': {
          // His first deed (levels/isle/meadow/script.js): he walks to the breach and sweeps the heap away, then sits.
          const d = e.deedTick ?? 0;
          if (e.deed === 'walk' || e.deed === 'aside') {
            // He walks as far as the rules moved him: waiting for the hero to step out of his way, he stands.
            const speed = Math.hypot(e.x - (e.px ?? e.x), e.z - (e.pz ?? e.z)) * 60;
            walk = (walk + speed * dt / (info.tall * 1.1)) % 1;
            return speed > .2 ? pose(info.walk, walk) : pose(info.rest, (t / 180) % 1);
          }
          if (e.deed === 'sweep') return pose('Sweep', Math.min(1, d / 54 * .95));
          if (e.deed === 'done') return pose('Sitting', (t / 200) % 1);
          return pose(t < 120 ? 'Healed' : 'Sitting', t < 120 ? t / 120 : (t / 200) % 1);
        }
        case 'sleep': return pose(info.guardian ? 'Sleep' : info.rest, 0);
        case 'fall': return pose('Thrown', Math.min(1, k));
        case 'dead': return pose('Death', Math.min(1, k * 1.4));
        default: {
          // A mood the rules give him outside his blows (Orrin's welcome, his laugh): its clip runs once, then rests.
          const mood = e.mood && info.moods?.[e.mood];
          if (mood && clips[mood]) { moodT = e.moodAt === moodFrom ? moodT + dt : 0; moodFrom = e.moodAt; return pose(mood, Math.min(.999, moodT / clips[mood].duration)); }
          // Walking: the walk's clip runs with the ground covered, not with time, so feet do not slide.
          const speed = Math.hypot(e.x - (e.px ?? e.x), e.z - (e.pz ?? e.z)) * 60;
          walk = (walk + speed * dt / (info.tall * 1.1)) % 1;
          return speed > .2 ? pose(speed > 5 && info.fast ? info.fast : info.walk, walk) : pose(info.rest, (t / 180) % 1);
        }
      }
    }
  };
}

/**
 * The Blot's bite reads from afar: through its wind-up it rises on its toes and its mouth gapes wide, a dark maw
 * rimmed with pale ash teeth that stands against the light behind it; it shuts as the lunge ends.
 */
// One maw for every Blot: its geometry and colours are made once and shared.
const MAW = {};
function makeBite(model) {
  const body = model.getObjectByName('Body'), legs = ['LegL', 'LegR'].map(n => model.getObjectByName(n));
  if (!body || !legs[0] || !legs[1]) return null;
  // The legs' length and the ball's height have no track in its clips: they are set from their rest every frame.
  const bodyY = body.position.y, bodyS = body.scale.y, legY = legs.map(leg => leg.scale.y);
  let stretched = false;
  const maw = new THREE.Group();
  MAW.inside ??= [new THREE.CircleGeometry(.5, 20).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1e0c22 })];
  MAW.teeth ??= [new THREE.RingGeometry(.5, .56, 20, 1).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd8d0da })];
  const inside = new THREE.Mesh(...MAW.inside), teeth = new THREE.Mesh(...MAW.teeth);
  teeth.position.x = -.004;
  maw.add(teeth, inside);
  // In the Body bone's frame (it has no turn of its own): on the ball's front, a little above its middle.
  maw.position.set(.27, .24, 0);
  maw.scale.set(1, 0, .62);
  maw.visible = false;
  body.add(maw);
  return (e, t) => {
    let open = 0, toes = 0;
    if (e.move === 'bite' && e.state === 'tell') {
      // As the rules time it (view: the wind-up runs to the contact at .72 of the tell).
      const ticks = Math.max(1, e.stateTicks ?? 1), k = Math.min(1, t / (ticks * .72));
      open = Math.min(1, k * 1.4);
      toes = Math.sin(Math.min(1, k * 1.2) * Math.PI / 2);
      // The ball stretched tall (the bite's clip keeps its own scale whole).
      body.scale.y = bodyS * (1 + .12 * toes);
      stretched = true;
    } else if (stretched) {
      body.scale.y = bodyS;
      stretched = false;
    }
    if (e.move === 'bite' && e.state === 'strike') open = Math.max(0, 1 - Math.min(1, t / Math.max(1, e.stateTicks ?? 1)) * 1.3);
    // Its little legs stretch to their tips and the ball rises on them.
    legs.forEach((leg, i) => { leg.scale.y = legY[i] * (1 + .5 * toes); });
    body.position.y = bodyY + .17 * .5 * toes;
    maw.visible = open > .02;
    maw.scale.set(1, .28 * open, .62);
  };
}

/**
 * The Watcher's pieces break away at the borders of his fight (tools/watcher.py marks them): the shader hides each
 * broken piece and shows its inside, and real stones fly from where it was, fall with weight, bounce and lie on the
 * floor until the fight is over. Only picture: the rules and the recordings know nothing of it. A retry brings him back
 * whole; a reload in the fight shows him as his part says, his stones already lying.
 */
/** A rough stone: an icosahedron pushed in and out a little at each corner, the same for every stone (each one
 *  stretched and turned its own way). */
function stoneShape() {
  const g = new THREE.IcosahedronGeometry(.5, 0), p = g.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, .78 + ((seen.size * 7919) % 13) / 13 * .4);
    const s = seen.get(key);
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * .9, p.getZ(i) * s);
  }
  g.computeVertexNormals();
  return g;
}

/** The dome of his head as one rock (watcher.glb's WatcherDome under his head bone): at the first border it leaves
 *  his head whole, falls, bounces once and rolls to the nearest of `rests` (the court's wall, where no one walks), the
 *  same place and the same lie for the same fall; it lies there half on its side as the proof of his fight. */
function makeDomeRock(model, calm, rests = null) {
  const rock = model.getObjectByName('WatcherDome');
  if (!rock) return { drop() {}, update() {}, reset() {} };
  const home = { parent: rock.parent, position: rock.position.clone(), quaternion: rock.quaternion.clone(), scale: rock.scale.clone() };
  // The dome's skin is the scan's, with open seams between its loose bits: tumbling, it is drawn from both sides.
  rock.material.side = THREE.DoubleSide;
  rock.geometry.computeBoundingBox();
  const box = rock.geometry.boundingBox, corner = new THREE.Vector3();
  // How high its middle stands when it lies turned by `turn` at `scale`: its lowest corner on the floor.
  const lieOf = (turn, scale) => {
    let low = 0;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).multiply(scale).applyQuaternion(turn);
      low = Math.min(low, corner.y);
    }
    return -low * .85;                                    // its corners are round: it sinks a little into its bed
  };
  const v = new THREE.Vector3(), spin = new THREE.Vector3(), rest = new THREE.Quaternion(), q = new THREE.Quaternion();
  let state = null;
  return {
    drop(e, group, resting) {
      if (state || !group.parent) return;
      group.parent.attach(rock);
      rock.visible = true;
      // Where it goes: the nearest resting place to where it leaves his head; with none, out from him.
      const at = rests?.reduce((best, p, i) => {
        const d = Math.hypot(p[0] - rock.position.x, p[1] - rock.position.z);
        return d < best.d ? { d, i, x: p[0], z: p[1] } : best;
      }, { d: Infinity }) ?? null;
      // One number per place (or the old random one without places) turns and tips it: the same fall, the same lie.
      const rnd = at ? (k => ((Math.sin((at.i + 1) * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1) : () => Math.random();
      const out = at ? Math.atan2(at.z - rock.position.z, at.x - rock.position.x) : Math.atan2(rock.position.z - e.z, rock.position.x - e.x) + (rnd(0) - .5) * .8;
      // It settles with its moss up or to the side, never face down: tipped up to 70 degrees, turned any way round.
      rest.setFromEuler(new THREE.Euler((rnd(1) < .5 ? 1 : -1) * (.25 + rnd(2) * .97), rnd(3) * 6, 0, 'YXZ'));
      const lie = lieOf(rest, rock.scale);
      const to = at ?? { x: e.x + Math.cos(out) * 3.8, z: e.z + Math.sin(out) * 3.8 };
      if (resting) {
        rock.position.set(to.x, (e.y ?? 0) + lie, to.z);
        rock.quaternion.copy(rest);
        state = { rest: true, lie, bounced: true, scale: rock.scale.clone(), to: null };
        return;
      }
      v.set(Math.cos(out) * 2.6, 3.5, Math.sin(out) * 2.6);
      spin.set(rnd(4) - .5, 0, rnd(5) - .5).normalize().multiplyScalar(calm ? 0 : 3.5);
      state = { rest: false, lie, bounced: false, scale: rock.scale.clone(), to: at ? { x: at.x, z: at.z } : null };
    },
    update(dt, floor, near) {
      if (!state) return;
      if (near && Math.hypot(rock.position.x - near.x, rock.position.z - near.z) < WAY + .6) state.going = true;
      const fade = state.going ? (state.fade = Math.max(0, (state.fade ?? 1) - dt * 2.5)) : 1;
      if (!state.rest) {
        v.y -= 18 * dt;
        rock.position.addScaledVector(v, dt);
        if (spin.lengthSq()) rock.quaternion.premultiply(q.setFromAxisAngle(v.clone().set(spin.x, 0, spin.z).normalize(), spin.length() * dt));
        if (rock.position.y < floor + state.lie) {
          rock.position.y = floor + state.lie;
          if (!state.bounced && v.y < -2) { state.bounced = true; v.y *= -.28; v.x *= .4; v.z *= .4; spin.multiplyScalar(.4); }
          else { state.rest = true; v.set(0, 0, 0); }
        }
      } else if (state.to) {
        // On the floor it rolls on to its place at the wall, slowing over its last metre, then settles there.
        const dx = state.to.x - rock.position.x, dz = state.to.z - rock.position.z, gap = Math.hypot(dx, dz);
        const stride = Math.min(gap, dt * ROLL * Math.min(1, .25 + gap));
        if (gap < .01) { rock.position.x = state.to.x; rock.position.z = state.to.z; state.to = null; }
        else {
          rock.position.x += dx / gap * stride; rock.position.z += dz / gap * stride;
          rock.position.y = floor + state.lie;
          if (!calm) rock.quaternion.premultiply(q.setFromAxisAngle(axis.set(dz / gap, 0, -dx / gap), stride / .8));
        }
      } else if (!rock.quaternion.equals(rest)) {
        // Settling onto its side, a heavy roll that slows.
        rock.quaternion.rotateTowards(rest, dt * 2.5);
      }
      rock.scale.copy(state.scale).multiplyScalar(Math.max(.001, fade));
      if (fade <= 0) rock.visible = false;
    },
    reset() {
      state = null;
      home.parent.add(rock);
      rock.position.copy(home.position); rock.quaternion.copy(home.quaternion); rock.scale.copy(home.scale);
      rock.visible = false;
    }
  };
}

function makePieces(model, info, uniforms, tall, rests) {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const debris = makeDebris(toon({ key: 'foe-watcher-stones', albedo: 'diffuseColor.rgb *= .8 + .35 * vnoise(vAt.xz * 5. + vAt.y * 3.);' }), 64, stoneShape());
  debris.mesh.name = 'watcher-stones';
  const dome = makeDomeRock(model, calm, rests);
  const bones = Object.fromEntries(Object.entries(info.bones).map(([k, n]) => [k, model.getObjectByName(n.replace(/[:.]/g, ''))]));
  // Each piece breaks into one or two big blocks (50 to 90 cm) and a handful of small ones; the dome falls whole.
  const STONES = { 1: [1, 4], 2: [2, 6], 3: [1, 5], 4: [2, 6] };
  const at = new THREE.Vector3(), from = new THREE.Vector3();
  let part = null, lost = 0, hp = null;
  const broken = parts => info.breaks.slice(0, parts).flat();
  const show = list => { const v = uniforms.uBroken.value; v.set(0, 0, 0, 0); for (const k of list) v.setComponent(k - 1, 1); };
  const fly = (k, e, resting) => {
    const bone = bones[k];
    if (!bone) return;
    bone.getWorldPosition(at);
    from.set(e.x, at.y, e.z);
    // Long after his fight (the seated statue) only the big ones still lie there.
    const [big, small] = STONES[k], n = big + (e.settled ? 0 : Math.round(small * (calm ? .5 : 1)));
    for (let i = 0; i < n; i++) {
      const heavy = i < big, out = Math.atan2(at.z - from.z, at.x - from.x) + (Math.random() - .5) * 1.8;
      const speed = heavy ? 1.5 + Math.random() * 2 : 2 + Math.random() * 4;
      // His own weathered stone: cool grey, darker than the sunlit ruin, now and then moss on a big one.
      const size = heavy ? .5 + Math.random() * .4 : .14 + Math.random() * .2, tone = .3 + Math.random() * .1;
      const mossy = heavy && Math.random() < .35;
      const where = resting ? { x: at.x + Math.cos(out) * (1 + Math.random() * 3), y: (e.y ?? 0) + size * .4, z: at.z + Math.sin(out) * (1 + Math.random() * 3) } : at;
      const stone = debris.add(where.x, where.y + (resting ? 0 : (Math.random() - .5) * .6), where.z, {
        vx: resting ? 0 : Math.cos(out) * speed, vy: resting ? 0 : 2 + Math.random() * 4, vz: resting ? 0 : Math.sin(out) * speed,
        size: [size * (1 + Math.random() * .4), size * (.55 + Math.random() * .3), size], color: mossy ? [tone * .85, tone * 1.05, tone * .7] : [tone, tone * .99, tone * 1.03], life: 1e9, floor: e.y ?? 0,
        ry: Math.random() * 6, rx: resting ? Math.PI / 2 * (Math.random() < .5 ? .1 : .9) : Math.random() * 6, rz: resting ? (Math.random() - .5) * .4 : Math.random() * 6,
        sx: calm ? 0 : (Math.random() - .5) * 10, sy: calm ? 0 : (Math.random() - .5) * 10
      });
      (heavy ? heavies : smalls).push(stone);
    }
  };
  const heavies = [], smalls = [];
  let waiting = null, seen = null;
  return {
    // The pool stays where it hangs (empty), so the stage's teardown still finds and frees it.
    reset() { part = null; lost = 0; hp = null; waiting = null; seen = null; show([]); uniforms.uWound.value = 0; uniforms.uBlaze.value = 0; debris.reset(); dome.reset(); heavies.length = smalls.length = 0; },
    update(e, dt, group, t = 0) {
      // The border is reached when he goes into his shift (the rules raise his part only when it ends): that frame is
      // the world's stop. A reload in the shift finds the border already passed.
      const now = (e.part ?? 0) + (e.state === 'shift' ? 1 : 0);
      // A retry (his part back to an earlier one) brings him back whole; a jump over more than one border at once (a
      // reload, the seated statue after his fight) shows him as he is, his stones already lying.
      if (part !== null && (now < part || now > part + 1)) this.reset();
      const release = foe => {
        for (const k of info.breaks[waiting.part - 1] ?? []) fly(k, foe, false);
        if ((info.breaks[waiting.part - 1] ?? []).includes(1)) dome.drop(foe, group, false);
        show(broken(waiting.part));
        waiting = null;
      };
      if (part === null) {
        // His first frame here: as his part says, the stones of what has gone already on the floor.
        show(broken(now));
        for (const k of broken(now)) fly(k, e, true);
        if (broken(now).includes(1)) dome.drop(e, group, true);
        lost = e.settled ? 0 : e.maxHp && e.hp !== undefined ? Math.max(0, e.maxHp - e.hp) : 0;
      } else if (now > part) {
        // A border: the world stops a few ticks (a great moment); through the stop his cracks blaze, and the pieces
        // go when the world moves again (or after 40 frames, if it never stood). One still waiting goes at once.
        if (waiting) release(e);
        waiting = { part: now, t, since: 0 };
      }
      part = now;
      if (waiting) {
        // The world's stop gives the view no time (dt is 0 while it stands): frames count instead.
        waiting.since++;
        uniforms.uBlaze.value = 1;
        if (t !== waiting.t || waiting.since > 40) release(e);
      } else uniforms.uBlaze.value = Math.max(0, uniforms.uBlaze.value - dt * 2.5);
      // Only open blows (and what falls on him) leave their mark; a blow on his guard does not.
      // The blow that ends a part already finds him in his shift: the state before it counts.
      if (hp !== null && e.hp < hp && (['open', 'stun'].includes(e.state) || (['open', 'stun'].includes(seen) && e.state === 'shift'))) lost += hp - e.hp;
      hp = e.hp;
      seen = e.state;
      uniforms.uWound.value = Math.min(1, lost / Math.max(1, e.maxHp ?? 1));
      // Once he is healed the small stones go; the big ones and the dome lie on as the proof of his fight, but for
      // those in his way as he walks and sweeps, which crumble away before him.
      if (e.state === 'awake') {
        for (const s of smalls) s.life = Math.min(s.life, s.t + 2.5);
        if (e.deed !== 'done') for (const s of heavies) if (Math.hypot(s.x - e.x, s.z - e.z) < WAY) s.life = Math.min(s.life, s.t + .4);
      }
      if (group.parent && debris.mesh.parent !== group.parent) group.parent.add(debris.mesh);
      debris.update(dt, () => e.y ?? 0);
      // Only while he walks or sweeps do the big stones in his way go; seated he leaves them be.
      dome.update(dt, e.y ?? 0, e.state === 'awake' && e.deed !== 'done' ? e : null);
    }
  };
}
