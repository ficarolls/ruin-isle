// The meadow's foes and its guardian drawn with isle-cast's models (public/blot.glb, slasher.glb, tusker.glb,
// watcher.glb): each a skinned copy in the toon light, posed every frame from its state in the rules, so the picture
// always shows what the rules do. A blow's clip is timed so its contact (the model's own `hit` share, from the file's
// `userData.<model>.blows`) lands on the tick the rules strike. The glows are those of src/lab/cast.js.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { toon } from './light.js';

// As src/lab/cast.js: the Watcher's eyes and seams glow violet while he is sick, his eyes gold once he wakes; the
// Tusker's violet eyes glow.
const GLOW_DARK = {
  head: 'varying float vEyes; varying float vSeams; uniform float uSick; uniform float uFight;\n',
  vertexHead: 'attribute float _eyes; attribute float _seams;\n',
  vertex: 'vEyes = _eyes; vSeams = _seams;\n',
  albedo: `
float dark = 1. - smoothstep(.1, .2, dot(diffuseColor.rgb, vec3(.3, .59, .11)));
vec3 violet = vec3(.75, .32, 1.6), gold = vec3(2.2, 1.45, .45);
// In his fight the sickness burns twice as strong: he comes forward out of the ruin's stone.
glow += dark * (vEyes * mix(gold, violet, uSick) * 1.4 + vSeams * violet * uSick * .9) * (1. + uFight);
`
};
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
  const info = FOES[name], uniforms = { uBurn: { value: 0 }, uGone: { value: 0 }, uSick: { value: 1 }, uFight: { value: 0 } };
  const model = clone(gltf.scene), group = new THREE.Group(), spin = new THREE.Group(), materials = [];
  model.traverse(o => {
    if (!o.isMesh) return;
    const glow = info.glow ?? {};
    o.material = toon({ key: `foe-${name}-${o.material.name}`, map: o.material.map, color: o.material.map ? 0xffffff : o.material.color,
      fade: true, uniforms, head: BURN + (glow.head ?? ''), vertexHead: glow.vertexHead ?? '', vertex: glow.vertex ?? '',
      albedo: (glow.albedo ?? '') + BURN_ALBEDO });
    materials.push(o.material);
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
  return {
    group, materials, uniforms,
    reset() { walk = 0; uniforms.uSick.value = 1; },
    update(e, dt, t) {
      this.posed(e, dt, t);
      bite?.(e, t);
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
