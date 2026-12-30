// The vigil's crowd: every husk and soldier is one instance of one mesh, so the whole crowd is one draw in the world
// and one in the sun's shadow. Its motions are baked at load into a small texture of bone matrices, and the shader
// poses each instance from it: the processor only chooses a clip and a moment for each one.
import * as THREE from 'three';
import { smoothstep } from '../geometry.js';
import { depth, toon } from './light.js';
import { GLINT } from '../enemies.js';
import { picksWeapon } from '../arsenal.js';
const armoured = run => picksWeapon(run);

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (value, goal, rate, dt) => value + (goal - value) * (1 - Math.exp(-rate * dt));
export const CROWD = ['husk', 'soldier'];
// The husk is child-high; a soldier is a grown one of the same kind.
const SIZE = { husk: 1.45, soldier: 2.05 };
const FPS = 30;
// Each blow's clip, and where in it each swing lands (as measured by tools/husk.py, the moment its hand moves fastest):
// the part before plays over the warning, so a swing lands on the game's tick. `limbs`: what lights up for each swing,
// -1 the left arm, 1 the right arm and the soldier's blade, 2 both.
export const BLOWS = {
  claw: { clip: 'Claw', at: [.315], limbs: [1] },
  flurry: { clip: 'Flurry', at: [.088, .579], limbs: [-1, 1] },
  // The pounce leaves the ground at `lift` of its clip, when the sim starts its flight.
  pounce: { clip: 'Pounce', at: [.471], limbs: [2], lift: .05 },
  cleave: { clip: 'Cleave', at: [.261], limbs: [1] },
  thrust: { clip: 'Thrust', at: [.213], limbs: [1] },
  spin: { clip: 'Spin', at: [.333], limbs: [1] }
};

// The walk clip covers about this many metres a second: the feet keep pace with the ground.
const STRIDE = 1.6;
// The model looks down +X; the game's bodies look down +Z.
const FACE = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
/** Bodies a blow throws up, by id: { t: seconds since, h: how high, life: seconds in the air }. The Keeper's hammer
 * (effects.js) writes them; the crowd only draws the arc. */
export const tossed = new Map();
/** How high each launched body hangs now, by id, in metres: written here from `e.juggle` (the tick until which the
 * rules keep it in the air), read by the effects so a blow's sparks meet the body where it is drawn. */
export const lifted = new Map();
// A launched body rises to hang about where the Keeper's air blows pass (he hangs low while they swing), each new air blow bumps it a little higher,
// and when the air chain ends it falls back.
export const JUGGLE = { height: 1.05, rise: 11, bump: .2, most: 1.6, gravity: 22 };
/** The lift of one body after `dt` seconds: `s` keeps its height and fall speed between pictures. */
export function juggleLift(s, until, tick, dead, dt) {
  const up = until > tick && !dead;
  if (up) {
    if (s.until !== until && s.lift > .3) s.lift = Math.min(JUGGLE.most, s.lift + JUGGLE.bump);
    s.until = until;
    s.lift += (JUGGLE.height - s.lift) * (1 - Math.exp(-JUGGLE.rise * dt));
    s.fall = 0;
  } else if (s.lift > 0) {
    s.fall += JUGGLE.gravity * dt;
    s.lift = Math.max(0, s.lift - s.fall * dt);
  }
  return s.lift;
}

/** Every frame of every clip, each bone as three rows of a matrix: one texel a row, one texture row a frame. */
export function bake(file) {
  let mesh;
  file.scene.traverse(o => { if (o.isSkinnedMesh) mesh ??= o; });
  const { skeleton } = mesh, bones = skeleton.bones.length;
  const root = file.scene, mixer = new THREE.AnimationMixer(root), clips = {};
  let rows = 0;
  for (const clip of file.animations) {
    const frames = Math.max(1, Math.round(clip.duration * FPS) + 1);
    clips[clip.name] = { row: rows, frames, seconds: clip.duration };
    rows += frames;
  }
  const data = new Float32Array(bones * 3 * 4 * rows), m = new THREE.Matrix4();
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.setScalar(1);
  for (const clip of file.animations) {
    const { row, frames } = clips[clip.name], action = mixer.clipAction(clip);
    // Played once and held, so the last frame is the clip's end and not its start again.
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    for (let f = 0; f < frames; f++) {
      mixer.setTime(Math.min(f / FPS, clip.duration));
      root.updateMatrixWorld(true);
      for (let b = 0; b < bones; b++) {
        // As three.js skins it (the mesh's own place included: a packed mesh carries its scale there), turned to +Z.
        m.multiplyMatrices(skeleton.bones[b].matrixWorld, skeleton.boneInverses[b])
          .premultiply(mesh.bindMatrixInverse).multiply(mesh.bindMatrix).premultiply(mesh.matrixWorld).premultiply(FACE);
        const e = m.elements, at = ((row + f) * bones * 3 + b * 3) * 4;
        for (let r = 0; r < 3; r++) data.set([e[r], e[4 + r], e[8 + r], e[12 + r]], at + r * 4);
      }
    }
    action.stop();
  }
  mixer.uncacheRoot(root);
  const texture = new THREE.DataTexture(data, bones * 3, rows, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  // Which arm each vertex follows most: that one lights up when it strikes.
  // -1 the left arm, 1 the right arm (and the blade), 3 the head, 0 the rest.
  const sideOf = skeleton.bones.map(b => /Left(Shoulder|Arm|ForeArm|Hand)/.test(b.name) ? -1 : /Right(Shoulder|Arm|ForeArm|Hand)/.test(b.name) ? 1 : /Head|Neck/.test(b.name) ? 3 : 0);
  // keeper-weapons: where the soldier wears his armour, by the bone a vertex follows most: the head, the shoulders, the
  // front of the chest and the forearms (1); the rest stays bare (0). The model looks down +X.
  const plateOf = skeleton.bones.map(b => /Head$|Shoulder$|ForeArm$/.test(b.name) ? 1 : /Spine1$|Spine2$/.test(b.name) ? 2 : 0);
  const { skinIndex, skinWeight, color, position } = mesh.geometry.attributes, count = skinIndex.count;
  const limb = new Float32Array(count), blade = new Float32Array(count), plate = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const bone = skinWeight.getX(i) >= skinWeight.getY(i) ? skinIndex.getX(i) : skinIndex.getY(i);
    limb[i] = sideOf[bone];
    blade[i] = color ? color.getX(i) : 0;
    plate[i] = plateOf[bone] === 1 || plateOf[bone] === 2 && position.getX(i) > -.06 ? 1 : 0;
  }
  return { mesh, texture, clips, bones, limb, blade, plate };
}

// GLSL: a pose is a clip moment between two baked frames, faded in from the moment the last clip stopped at.
const ATTRIBUTES = 'attribute vec4 aFrames; attribute vec2 aBlend; attribute vec4 aLife; attribute vec4 aLook; attribute vec4 skinIndex; attribute vec4 skinWeight; attribute float aLimb; attribute float aBlade; attribute float aPlate;\n';
export const SKIN_HEAD = /* glsl */`
uniform highp sampler2D uBones;
mat4 boneAt(float row, float bone) {
  ivec2 p = ivec2(int(bone + .5) * 3, int(row + .5));
  vec4 a = texelFetch(uBones, p, 0), b = texelFetch(uBones, p + ivec2(1, 0), 0), c = texelFetch(uBones, p + ivec2(2, 0), 0);
  return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.);
}
mat4 skinAt(float row) { return skinWeight.x * boneAt(row, skinIndex.x) + skinWeight.y * boneAt(row, skinIndex.y); }
mat4 crowdPose() {
  mat4 pose = skinAt(aFrames.x) * (1. - aBlend.x) + skinAt(aFrames.y) * aBlend.x;
  if (aBlend.y > 0.) pose = pose * (1. - aBlend.y) + skinAt(aFrames.z) * aBlend.y;
  return pose;
}
`;
// The same pose for the picture and for its shadow.
export const SKIN = 'mat4 crowd = crowdPose();';
const PLACE = 'transformed = (crowd * vec4(transformed, 1.)).xyz;';
// Only a soldier carries the blade: on a husk its vertices fold away into one point.
const BLADE = 'if (aBlade > .5 && aLook.x < .5) transformed = vec3(0.);';
// A body that has burned away leaves no shadow.
const SHADOW = SKIN + PLACE + BLADE + ' transformed *= step(aLife.x, .55);';

// Limb codes are not blended across a triangle: the neck seam must not read as an arm.
const HEAD = 'varying vec4 vLife; varying vec4 vLook; flat varying float vLimb; varying float vBlade; varying float vPlate;\n';
// The picture: dark violet body, pale mask, magenta cracks and eyes. Here they become burnt wood, bone and violet fire.
const ALBEDO = /* glsl */`
vec3 tex = diffuseColor.rgb;
// Thin cracks: only the brightest violet of the picture glows; the eyes are those on the head.
float glowing = smoothstep(.3, .42, tex.b) * smoothstep(.2, .3, tex.b - tex.g) * (1. - vBlade);
float mask = smoothstep(.2, .32, tex.g) * (1. - vBlade), eyes = glowing * step(2.5, vLimb);
// Dull burnt wood, near black with a breath of violet; grain, no shine. The mask stays pale bone.
float grain = vnoise(vAt.xy * 9. + vAt.z * 4.) * .6 + vnoise(vAt.zy * 23.) * .4;
vec3 wood = vec3(.05, .036, .055) * (.65 + .7 * grain);
diffuseColor.rgb = mix(wood, vec3(.8, .76, .74) * clamp(tex.g / .37, .6, 1.1), mask);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.1, .03, .16), glowing);
// The blade: black glass.
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.025, .02, .04), vBlade);
// keeper-weapons: the soldier's armour, pale cold steel plates over the black (vLook.z: 0 bare, 1 + the scratch glow of
// the last blade it turned); the bone mask of the face stays bone.
// Only an armoured soldier's plates pay for the steel: the bare crowd skips it (one branch, the same for a whole body).
float armour = 0., scratch = 0.;
if (vLook.z > .5 && vPlate > .5) {
  armour = (1. - vBlade) * (1. - mask);
  scratch = clamp(vLook.z - 1., 0., 1.);
  vec3 steel = vec3(.6, .65, .73) * (.82 + .3 * vnoise(vAt.xy * 14. + vAt.z * 9.));
  diffuseColor.rgb = mix(diffuseColor.rgb, steel, armour);
}
// The striker: its eyes and the arm or blade that will strike burn far brighter than the rest, through the warning.
float side = vLook.y, striking = side > 1.5 ? step(.5, abs(vLimb)) * step(abs(vLimb), 1.5) : step(.5, vLimb * side) * step(vLimb * side, 1.5);
float burn = vLife.w, glint = vLook.w;
glow = vec3(.75, .26, 1.7) * glowing * (.9 + .3 * sin(uTime * 4. + vLife.z * 6.2832));
glow += vec3(1.2, .45, 2.6) * eyes * burn * 3.;
glow += vec3(.8, .3, 1.9) * striking * burn * (.6 + 2.2 * glowing + 1.4 * vBlade);
// Only in the moment of the glint does the whole body flash, and the striking limb flares white-violet.
glow += vec3(.5, .2, 1.1) * glint * (1. - mask) * .8 + vec3(1.6, 1.25, 2.4) * striking * glint * glint * 2.;`;
const AFTER = /* glsl */`
// The armour's hard cold rim, so a soldier reads from far off among the black husks; a blade it turned leaves its glow.
if (armour > 0.) outgoingLight += armour * (vec3(.75, .85, 1.1) * pow(1. - max(dot(n, v), 0.), 2.5) * 1.6 + vec3(1.4, 1.35, 1.2) * scratch * scratch * .7);
// A shade that winds up gets a strong violet rim: it stands out of the crowd and keeps its shape.
outgoingLight += vec3(.6, .22, 1.4) * pow(1. - max(dot(n, v), 0.), 4.) * 2. * vLife.w * (1. - mask);
float gone = vnoise(vAt.xy * 7. + vAt.z * 5.); if (gone < vLife.x) discard;
outgoingLight += vec3(.85, .38, 1.7) * smoothstep(vLife.x + .14, vLife.x, gone) * step(.001, vLife.x) * 2.;
outgoingLight = mix(outgoingLight, vec3(1.6, 1.45, 1.2), vLife.y);`;

/**
 * One shade's clip and how far into it (0 to 1) from its state in the run, written into `out`; false for the looping
 * walk and idle. A blow is one sweep of its clip: the warning up to its first swing, the swings, then the recovery.
 */
function moment(e, t, out, tuning) {
  const k = e.stateTicks ? Math.min(1, t / e.stateTicks) : 0, blow = BLOWS[e.move];
  switch (e.state) {
    case 'spawn': out.clip = 'Rise'; out.at = k; return true;
    case 'flinch': out.clip = 'Hit'; out.at = k; return true;
    case 'dead': out.clip = 'Die'; out.at = Math.min(1, k * 1.6) * .8; return true;
  }
  if (!blow || !['tell', 'strike', 'recover'].includes(e.state)) return false;
  const first = blow.at[0], last = blow.at.at(-1);
  out.clip = blow.clip;
  const since = e.since ?? 0, rest = e.stateTicks > since ? Math.min(1, (t - since) / (e.stateTicks - since)) : 1;
  // The flight is the rules' own (`leap` ticks before the blow lands).
  const flight = tuning[e.type].attacks[e.move]?.leap ?? 0, ground = Math.max(0, e.stateTicks - flight);
  out.at = e.state === 'tell' ? (blow.lift && flight ? (t < ground ? blow.lift * t / ground : blow.lift + (first - blow.lift) * Math.min(1, (t - ground) / flight)) : first * k)
    : e.state === 'strike' ? first + (last - first) * Math.min(1, t / Math.max(1, e.stateTicks - 1)) : last + (1 - last) * rest;
  return true;
}

/** How the striking limb burns, which one, and its glint, from the shade's pending swings: written into `out`. */
function warning(e, run, mix, out) {
  out.side = 0; out.burn = 0; out.glint = 0;
  const blow = BLOWS[e.move];
  if (!blow || e.state !== 'tell' && e.state !== 'strike') return;
  // Marks that have landed leave the run: those still there are the swings to come, the nearest first.
  let pending = 0, left = Infinity;
  for (const mark of run.marks) if (mark.enemyId === e.id && !mark.done) {
    pending++;
    left = Math.min(left, mark.due - run.tick - mix);
  }
  out.side = blow.limbs[Math.min(Math.max(0, blow.at.length - pending), blow.limbs.length - 1)];
  // It shows from the first tick of its warning, and burns brighter as the blow comes.
  out.burn = e.state === 'tell' ? .5 + .5 * smoothstep(0, 1, Math.min(1, (e.stateTick + mix) / e.stateTicks * 1.6)) : 1;
  out.glint = Math.max(0, 1 - Math.abs(left - GLINT) / 4);
}

/** The crowd for `count` bodies at most. update() reads run.enemies; nothing here changes the run. */
export function makeHorde(file, count, ground) {
  const baked = bake(file), { clips } = baked, source = baked.mesh.geometry;
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) geometry.setAttribute(name, source.getAttribute(name));
  geometry.setIndex(source.index);
  const frames = new Float32Array(count * 4), blends = new Float32Array(count * 2), life = new Float32Array(count * 4), look = new Float32Array(count * 4);
  const attributes = [['aFrames', frames, 4], ['aBlend', blends, 2], ['aLife', life, 4], ['aLook', look, 4]].map(([name, array, size]) => {
    const attribute = new THREE.InstancedBufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
    return attribute;
  });
  const uniforms = { uBones: { value: baked.texture } };
  geometry.setAttribute('aLimb', new THREE.BufferAttribute(baked.limb, 1));
  geometry.setAttribute('aBlade', new THREE.BufferAttribute(baked.blade, 1));
  geometry.setAttribute('aPlate', new THREE.BufferAttribute(baked.plate, 1));
  const material = toon({
    key: 'horde', map: baked.mesh.material.map, head: HEAD, vertexHead: ATTRIBUTES + SKIN_HEAD, uniforms,
    normal: SKIN + ' objectNormal = mat3(crowd) * objectNormal;',
    vertex: PLACE + BLADE + ' vLife = aLife; vLook = aLook; vLimb = aLimb; vBlade = aBlade; vPlate = aPlate;', albedo: ALBEDO, after: AFTER
  });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.customDepthMaterial = depth({ key: 'horde', vertexHead: ATTRIBUTES + SKIN_HEAD, vertex: SHADOW, uniforms });
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = mesh.receiveShadow = true;
  // Three can select and link a new lighting variant even for zero instances.
  // Keep both the world and the sun's pass out of the empty crowd.
  function show(n) {
    mesh.count = n;
    mesh.visible = n > 0;
  }
  show(0);
  // The crowd stands all over the square: bounds round one body would cull the rest.
  mesh.frustumCulled = false;
  mesh.name = 'horde';

  const shown = new Map(), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3(), scale = new THREE.Vector3();
  const once = { clip: '', at: 0 }, cue = { side: 0, burn: 0, glint: 0 };
  /** Writes the two baked frames round a moment of a clip, and how far between them, into slot n. */
  function place(n, name, seconds, loop, s) {
    const clip = clips[name], span = clip.frames - 1, f = Math.max(0, seconds) * FPS;
    const whole = loop ? f % Math.max(1, span) : Math.min(f, span), a = Math.floor(whole);
    s.row = clip.row + a;
    frames[n * 4] = s.row;
    frames[n * 4 + 1] = clip.row + Math.min(a + 1, span);
    blends[n * 2] = whole - a;
  }
  return {
    mesh, texture: baked.texture, clips,
    reset() { shown.clear(); tossed.clear(); lifted.clear(); show(0); },
    update(run, mix, dt) {
      let n = 0;
      for (const e of run.enemies) {
        if (!CROWD.includes(e.type) || n >= count) continue;
        const x = lerp(e.px, e.x, mix), z = lerp(e.pz, e.z, mix), goal = Math.atan2(e.fx, e.fz);
        let s = shown.get(e.id);
        if (!s) shown.set(e.id, s = { yaw: goal, flash: 0, loop: (e.id * .37) % 1, clip: null, from: -1, row: 0, fade: 0, tick: 0, phase: (e.id * .618034) % 1, lift: 0, fall: 0, until: 0 });
        s.tick = run.tick;
        s.yaw += Math.atan2(Math.sin(goal - s.yaw), Math.cos(goal - s.yaw)) * (1 - Math.exp(-13 * dt));
        s.flash = ease(s.flash, e.flash < 4 ? .9 : 0, e.flash < 4 ? 60 : 20, dt);
        const pace = Math.hypot(e.x - e.px, e.z - e.pz) * 60, walking = e.state === 'move' && pace > .3;
        const played = moment(e, e.stateTick + mix, once, run.tuning), clip = played ? once.clip : walking ? 'Walk' : 'Idle';
        s.loop += dt * (walking ? pace / STRIDE : 1);
        if (clip !== s.clip) {
          // A new clip fades in over a moment from where the old one stood.
          s.from = s.clip ? s.row : -1;
          s.clip = clip;
          s.fade = s.from < 0 ? 0 : 1;
        }
        place(n, clip, played ? once.at * clips[clip].seconds : s.loop, !played, s);
        s.fade = Math.max(0, s.fade - dt / .12);
        frames[n * 4 + 2] = s.from < 0 ? s.row : s.from;
        blends[n * 2 + 1] = s.fade;
        const k = e.stateTicks ? (e.stateTick + mix) / e.stateTicks : 0;
        // A striker swells a little as it winds up: its silhouette grows out of the crowd.
        const size = SIZE[e.type] * (1 + .08 * (e.state === 'tell' ? smoothstep(0, 1, k) : e.state === 'strike' ? 1 : 0));
        const toss = tossed.get(e.id);
        let lift = 0;
        if (toss) {
          const t = toss.t / toss.life;
          lift = toss.h * 4 * t * (1 - t);
          toss.t += dt;
          if (toss.t >= toss.life) tossed.delete(e.id);
        }
        const hang = juggleLift(s, e.juggle ?? 0, run.tick + mix, e.state === 'dead', dt);
        if (hang > 0) lifted.set(e.id, hang); else lifted.delete(e.id);
        // The stage's ground search stops just above Tavi. A higher ramp can still support the foe.
        at.set(x, (ground(x, z) ?? e.y ?? 0) + lift + hang, z);
        matrix.compose(at, turn.setFromAxisAngle(up, s.yaw), scale.set(size, size, size));
        mesh.setMatrixAt(n, matrix);
        life[n * 4] = e.state === 'dead' ? smoothstep(.35, 1, k) * 1.05 : 0;
        life[n * 4 + 1] = s.flash;
        life[n * 4 + 2] = s.phase;
        warning(e, run, mix, cue);
        life[n * 4 + 3] = cue.burn;
        look[n * 4] = e.type === 'soldier' ? 1 : 0;
        // The soldier's armour where the player picks the weapon, until the hammer breaks it (src/reactions.js).
        look[n * 4 + 2] = e.type === 'soldier' && armoured(run) && !e.armorBroken ? 1 + .99 * Math.min(1, s.flash / .9) : 0;
        look[n * 4 + 1] = cue.side;
        look[n * 4 + 3] = cue.glint;
        n++;
      }
      for (const [id, s] of shown) if (s.tick !== run.tick) { shown.delete(id); lifted.delete(id); }
      show(n);
      mesh.instanceMatrix.needsUpdate = true;
      for (const attribute of attributes) attribute.needsUpdate = true;
    }
  };
}
