// The meadow's foes and its guardian drawn with isle-cast's models (public/blot.glb, slasher.glb, tusker.glb,
// watcher.glb): each a skinned copy in the toon light, posed every frame from its state in the rules, so the picture
// always shows what the rules do. A blow's clip is timed so its contact (the model's own `hit` share, from the file's
// `userData.<model>.blows`) lands on the tick the rules strike. The glows are those of src/lab/cast.js.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { toon } from './light.js';
import { makeDebris } from './toys.js';
import { GLOW_DARK, pieceDepth } from './glows.js';

// The Watcher's glow and his broken pieces: src/view/glows.js (the lab's cast page draws him with the same).
const GLOW_VIOLET = { albedo: `
float violet = smoothstep(.1, .22, diffuseColor.b - diffuseColor.g) * smoothstep(.0, .06, diffuseColor.r - diffuseColor.g);
glow += violet * vec3(.8, .35, 1.6) * 1.3;
` };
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
  watcher: { file: 'watcher', tall: 5.4, glow: GLOW_DARK, walk: 'Walk', rest: 'Idle', guardian: true, moves: {
    fist: 'Fist', sweep: 'Sweep', stones: 'Stones', club: 'ClubLeft', smash: 'ClubRight', charge: 'Charge', quake: 'Sweep'
  } }
};

/** One foe's picture: `{ group, materials, uniforms, update(e, dt, t, run), reset }` as view/foes.js wants it. */
export function makeModelFoe(name, gltf) {
  const info = FOES[name], uniforms = { uBurn: { value: 0 }, uGone: { value: 0 }, uSick: { value: 1 }, uFight: { value: 0 }, uBroken: { value: new THREE.Vector4() }, uWound: { value: 0 }, uBlaze: { value: 0 } };
  const model = clone(gltf.scene), group = new THREE.Group(), spin = new THREE.Group(), materials = [];
  model.traverse(o => {
    if (!o.isMesh) return;
    const glow = info.glow ?? {};
    o.material = toon({ key: `foe-${name}-${o.material.name}`, map: o.material.map, color: o.material.map ? 0xffffff : o.material.color,
      fade: true, uniforms, head: BURN + (glow.head ?? ''), vertexHead: glow.vertexHead ?? '', vertex: glow.vertex ?? '',
      albedo: (glow.albedo ?? '') + BURN_ALBEDO });
    materials.push(o.material);
    if (o.geometry.attributes._piece) o.customDepthMaterial = pieceDepth(THREE, uniforms);
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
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
  let walk = 0, moodT = 0, moodFrom = null, brace = 0, braceSeen = undefined;
  const bite = name === 'blot' ? makeBite(model) : null;
  const pieces = gltf.scene.userData?.[info.file]?.pieces ? makePieces(model, gltf.scene.userData[info.file].pieces, uniforms, info.tall) : null;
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
  return {
    group, materials, uniforms,
    reset() { walk = 0; uniforms.uSick.value = 1; pieces?.reset(); },
    update(e, dt, t) {
      if (playing) playing.weight = 1;
      this.posed(e, dt, t);
      bite?.(e, t);
      if (pieces) {
        pieces.update(e, dt, group, t);
        // After his second border he holds himself as one hurt: a share of his tired stance under his walk and rest.
        const plain = !['tell', 'strike', 'recover', 'open', 'flinch', 'dizzy', 'stun', 'shift', 'awake', 'sleep', 'fall', 'dead'].includes(e.state);
        hold('Tired', .55, plain && (e.part ?? 0) >= 2 ? .35 : 0);
      }
    },
    posed(e, dt, t) {
      // Gone as the rules' dead fade says (view/foes.js sets uGone): through the toon's own dust.
      for (const m of materials) if (m.userData.uniforms.uFade) m.userData.uniforms.uFade.value = 1 - uniforms.uGone.value;
      const ticks = Math.max(1, e.stateTicks ?? 1), k = Math.min(1, t / ticks);
      const clip = info.moves[e.move], meta = blows[clip] ?? { hit: .55, end: .85 };
      if (column) column.visible = !!e.club;
      uniforms.uSick.value = e.state === 'awake' ? Math.max(0, uniforms.uSick.value - dt * .5) : 1;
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
function makePieces(model, info, uniforms, tall) {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const debris = makeDebris(toon({ key: 'foe-watcher-stones', albedo: 'diffuseColor.rgb *= .82 + .3 * vnoise(vAt.xz * 7.);' }), 64);
  debris.mesh.name = 'watcher-stones';
  const bones = Object.fromEntries(Object.entries(info.bones).map(([k, n]) => [k, model.getObjectByName(n.replace(/[:.]/g, ''))]));
  const STONES = { 1: 8, 2: 12, 3: 6, 4: 14 };
  const at = new THREE.Vector3(), from = new THREE.Vector3();
  let part = null, lost = 0, hp = null, fade = 1;
  const broken = parts => info.breaks.slice(0, parts).flat();
  const show = list => { const v = uniforms.uBroken.value; v.set(0, 0, 0, 0); for (const k of list) v.setComponent(k - 1, 1); };
  const fly = (k, e, resting) => {
    const bone = bones[k];
    if (!bone) return;
    bone.getWorldPosition(at);
    from.set(e.x, at.y, e.z);
    const n = Math.round(STONES[k] * (calm ? .5 : 1));
    for (let i = 0; i < n; i++) {
      const out = Math.atan2(at.z - from.z, at.x - from.x) + (Math.random() - .5) * 1.8, speed = 2 + Math.random() * 4;
      const size = tall * (.04 + Math.random() * .05), tone = .5 + Math.random() * .16;
      const where = resting ? { x: at.x + Math.cos(out) * (1 + Math.random() * 3), y: (e.y ?? 0) + size * .4, z: at.z + Math.sin(out) * (1 + Math.random() * 3) } : at;
      debris.add(where.x, where.y + (resting ? 0 : (Math.random() - .5) * .6), where.z, {
        vx: resting ? 0 : Math.cos(out) * speed, vy: resting ? 0 : 2 + Math.random() * 4, vz: resting ? 0 : Math.sin(out) * speed,
        size: [size * 1.2, size, size], color: [tone, tone, tone + .02], life: 1e9, floor: e.y ?? 0,
        sx: calm ? 0 : (Math.random() - .5) * 10, sy: calm ? 0 : (Math.random() - .5) * 10
      });
    }
  };
  let waiting = null, seen = null;
  return {
    // The pool stays where it hangs (empty), so the stage's teardown still finds and frees it.
    reset() { part = null; lost = 0; hp = null; fade = 1; waiting = null; seen = null; show([]); uniforms.uWound.value = 0; uniforms.uBlaze.value = 0; debris.reset(); },
    update(e, dt, group, t = 0) {
      // The border is reached when he goes into his shift (the rules raise his part only when it ends): that frame is
      // the world's stop. A reload in the shift finds the border already passed.
      const now = (e.part ?? 0) + (e.state === 'shift' ? 1 : 0);
      // A retry (his part back to an earlier one): whole again, as a fresh fight.
      if (part !== null && now < part) this.reset();
      if (part === null) {
        // His first frame here: as his part says, the stones of what has gone already on the floor.
        show(broken(now));
        for (const k of broken(now)) fly(k, e, true);
        lost = e.maxHp && e.hp !== undefined ? Math.max(0, e.maxHp - e.hp) : 0;
      } else if (now > part) {
        // A border: the world stops a few ticks (a great moment); through the stop his cracks blaze, and the pieces
        // go when the world moves again (or after 40 frames, if it never stood).
        waiting = { part: now, t, since: 0 };
      }
      part = now;
      if (waiting) {
        // The world's stop gives the view no time (dt is 0 while it stands): frames count instead.
        waiting.since++;
        uniforms.uBlaze.value = 1;
        if (t !== waiting.t || waiting.since > 40) {
          for (const k of info.breaks[waiting.part - 1] ?? []) fly(k, e, false);
          show(broken(waiting.part));
          waiting = null;
        }
      } else uniforms.uBlaze.value = Math.max(0, uniforms.uBlaze.value - dt * 2.5);
      // Only open blows (and what falls on him) leave their mark; a blow on his guard does not.
      // The blow that ends a part already finds him in his shift: the state before it counts.
      if (hp !== null && e.hp < hp && (['open', 'stun'].includes(e.state) || (['open', 'stun'].includes(seen) && e.state === 'shift'))) lost += hp - e.hp;
      hp = e.hp;
      seen = e.state;
      uniforms.uWound.value = Math.min(1, lost / Math.max(1, e.maxHp ?? 1));
      // The stones lie until the fight is over, then go with his sickness.
      fade = e.state === 'awake' ? Math.max(0, fade - dt / 3) : 1;
      if (group.parent && debris.mesh.parent !== group.parent) group.parent.add(debris.mesh);
      debris.update(dt, () => e.y ?? 0);
      if (fade <= 0) debris.reset();
    }
  };
}
